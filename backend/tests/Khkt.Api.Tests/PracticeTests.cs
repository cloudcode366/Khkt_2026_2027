using System.Net;
using System.Net.Http.Json;
using Khkt.Api.Data;
using Khkt.Api.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Khkt.Api.Tests;

/// <summary>Hàm thuần chọn kho câu luyện tập (PracticeSelection.BuildPool).</summary>
public class PracticeSelectionTests
{
    private static QuestionDto Q(string id, SkillCode skill, int level, QuestionType type = QuestionType.MCQ) =>
        new() { Id = id, Type = type, Skill = skill, Level = level, Prompt = "?" };

    /// <summary>Mỗi kỹ năng 3 bậc × 3 câu = 54 câu.</summary>
    private static List<QuestionDto> Bank() =>
        [.. from s in Skills.All from l in new[] { 1, 2, 3 } from i in Enumerable.Range(1, 3) select Q($"{s}-{l}-{i}".ToLowerInvariant(), s, l)];

    private static readonly Dictionary<string, DateTimeOffset> None = [];

    [Fact]
    public void Pool_Is30_About70PercentPlanSkill_AllLevels_StartLevelFirst()
    {
        var pool = PracticeSelection.BuildPool(Bank(), None, SkillCode.NN, 2, "hs|w");
        Assert.Equal(PracticeSelection.PoolSize, pool.Count);
        Assert.Equal(pool.Count, pool.Select(q => q.Id).Distinct().Count());
        // Kỹ năng NN chỉ có 9 câu → lấy hết, phần còn lại bù bằng kỹ năng khác.
        Assert.Equal(9, pool.Count(q => q.Skill == SkillCode.NN));
        Assert.Equal(SkillCode.NN, pool[0].Skill);
        Assert.Equal(2, pool[0].Level);
        Assert.Equal(new[] { 1, 2, 3 }, pool.Where(q => q.Skill == SkillCode.NN).Take(3).Select(q => q.Level).Order());

        // Đủ câu: đúng 21 câu kỹ năng kế hoạch / 9 câu kỹ năng khác, kỹ năng khác xen kẽ đều.
        var big = Bank().Concat(Enumerable.Range(1, 30).Select(i => Q($"nn-x{i}", SkillCode.NN, 1 + i % 3))).ToList();
        pool = PracticeSelection.BuildPool(big, None, SkillCode.NN, 1, "hs|w");
        Assert.Equal(21, pool.Count(q => q.Skill == SkillCode.NN));
        var others = pool.Where(q => q.Skill != SkillCode.NN).ToList();
        Assert.Equal(9, others.Count);
        Assert.Equal(5, others.Select(q => q.Skill).Distinct().Count());
        Assert.All(others.Take(5), q => Assert.Equal(1, q.Level)); // trong kỹ năng khác: ưu tiên bậc gần bậc bắt đầu
    }

    [Fact]
    public void UnansweredFirst_ThenLeastRecentlyAnswered()
    {
        var bank = Bank().Where(q => q.Skill == SkillCode.SX).ToList(); // 9 câu
        var t0 = DateTimeOffset.Parse("2026-11-01T00:00:00Z", System.Globalization.CultureInfo.InvariantCulture);
        var answered = bank.Take(7).Select((q, i) => (q.Id, At: t0.AddDays(7 - i))).ToDictionary(x => x.Id, x => x.At);

        var pool = PracticeSelection.BuildPool(bank, answered, SkillCode.SX, 1, "hs|w");
        Assert.Equal(9, pool.Count);
        Assert.All(pool.Take(2), q => Assert.False(answered.ContainsKey(q.Id)));
        // Câu đã làm: làm lâu nhất trước (cùng bậc), xen kẽ bậc.
        var rest = pool.Skip(2).ToList();
        foreach (var level in new[] { 1, 2, 3 })
        {
            var times = rest.Where(q => q.Level == level).Select(q => answered[q.Id]).ToList();
            Assert.Equal(times.Order(), times);
        }
    }

    [Fact]
    public void NoFocusSkill_MixesAllSkills_AndIsStablePerSalt()
    {
        var pool = PracticeSelection.BuildPool(Bank(), None, null, 1, "hs-a|w");
        Assert.Equal(Skills.All, pool.Take(6).Select(q => q.Skill));
        Assert.All(pool.Take(6), q => Assert.Equal(1, q.Level));
        Assert.Equal(pool.Select(q => q.Id), PracticeSelection.BuildPool(Bank(), None, null, 1, "hs-a|w").Select(q => q.Id));
        Assert.Empty(PracticeSelection.BuildPool([], None, SkillCode.NB, 1, "x"));
    }
}

/// <summary>GET /api/practice/session.</summary>
public class PracticeApiTests : IDisposable
{
    private readonly ApiFactory factory = new(); // tuần ghim 16/11
    public void Dispose() => factory.Dispose();

    private static readonly string[] Placement =
        ["nb-1", "nb-2", "nb-3", "yc-1", "yc-2", "yc-3", "nn-1", "nn-2", "nn-3", "sx-1", "sx-2", "sx-3", "dd-1", "dd-2", "dd-3", "ln-1", "ln-2", "ln-3", "write-1", "speak-1"];

    private async Task WithDb(Func<AppDbContext, Task> run)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await run(db);
        await db.SaveChangesAsync();
    }

    [Fact]
    public async Task StudentOnly()
    {
        foreach (var user in new[] { "gv.lan", "bgh.hung" })
        {
            var (c, _) = await factory.LoginAsync(user);
            Assert.Equal(HttpStatusCode.Forbidden, (await c.GetAsync("/api/practice/session")).StatusCode);
        }
        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.CreateClient().GetAsync("/api/practice/session")).StatusCode);
    }

    [Fact]
    public async Task NoPlan_WeakestSkillOfLatestSnapshot_Level1_SeedAssigned_NoAnswerKeysForOpenQuestions()
    {
        var (student, _) = await factory.LoginAsync("an.150313");
        var raw = await student.GetStringAsync("/api/practice/session");
        Assert.Contains("\"plan\":null", raw);
        var s = (await student.GetFromJsonAsync<PracticeSessionDto>("/api/practice/session", ApiFactory.Json))!;

        Assert.Equal("2026-11-16", s.WeekStart);
        Assert.Equal((8, 7), (s.Assigned, s.Completed)); // số liệu seed tuần 16/11
        Assert.Null(s.Plan);
        Assert.Equal((SkillCode.LN, 1), (s.FocusSkill!.Value, s.StartLevel)); // LN 68 là điểm thấp nhất
        Assert.NotEmpty(s.Questions);
        Assert.Equal(SkillCode.LN, s.Questions[0].Skill);
        // Em chưa làm bài đầu vào → câu đầu vào để dành, không đưa vào luyện tập.
        Assert.DoesNotContain(s.Questions, q => Placement.Contains(q.Id));
        Assert.All(s.Questions, q => Assert.True(q.KeyPoints is null && q.SampleAnswer is null && q.GraderNote is null));
        Assert.Contains(s.Questions, q => q.CorrectOptionId is not null);
        // Câu đã làm (q-nb-1 trong seed) đứng sau mọi câu chưa làm cùng nhóm kỹ năng khác.
        var nb1 = s.Questions.FindIndex(q => q.Id == "q-nb-1");
        if (nb1 >= 0)
        {
            var answered = new[] { "q-nb-1", "q-nn-1", "q-sx-1", "q-dd-w1" };
            Assert.DoesNotContain(s.Questions.Skip(nb1), q => q.Skill != SkillCode.LN && !answered.Contains(q.Id));
        }
    }

    [Fact]
    public async Task ApprovedPlan_EditedValuesWin_HiddenExcluded_AnsweredPlacementIncluded()
    {
        await WithDb(async db =>
        {
            db.WeekProgress.RemoveRange(db.WeekProgress.Where(p => p.StudentId == "hs-hoa"));
            db.Proposals.Add(new ProposalEntity
            {
                Id = "prop-test-plan", Kind = ProposalKind.WEEKLY_PLAN, StudentIds = ["hs-hoa"], Title = "Kế hoạch", Body = "…",
                CreatedAt = DateTimeOffset.UtcNow, Decision = ProposalDecision.EDITED, WeekStart = "2026-11-09",
                Data = new ProposalData { Skill = SkillCode.SX, Count = 6, Level = 2, Support = SupportMode.KEYWORD, Edited = new EditedPlan(5, 3, SupportMode.SAMPLE) },
            });
            // Kế hoạch chưa duyệt không được tính.
            db.Proposals.Add(new ProposalEntity
            {
                Id = "prop-test-pending", Kind = ProposalKind.WEEKLY_PLAN, StudentIds = ["hs-hoa"], Title = "x", Body = "x",
                CreatedAt = DateTimeOffset.UtcNow, Decision = ProposalDecision.PENDING, WeekStart = "2026-11-16",
                Data = new ProposalData { Skill = SkillCode.NB, Count = 9, Level = 1, Support = SupportMode.TEXT },
            });
            // Thu nhỏ ngân hàng (không phụ thuộc số câu trong Seed/questions): chỉ để hiện vài câu, q-sx-1 bị ẩn.
            string[] visible = ["sx-2", "sx-3", "q-nb-1", "q-nb-2", "q-yc-1"];
            foreach (var q in db.Questions) q.Hidden = !visible.Contains(q.Id);
            db.Attempts.Add(new AttemptEntity
            {
                Id = "hoa-sx-2", StudentId = "hs-hoa", QuestionId = "sx-2", Answer = new AttemptAnswer { Order = ["a"] },
                StartedAt = "2026-11-17T01:00:00Z", SubmittedAt = "2026-11-17T01:01:00Z",
                SubmittedAtUtc = DateTimeOffset.Parse("2026-11-17T01:01:00Z", System.Globalization.CultureInfo.InvariantCulture),
                ReceivedAt = DateTimeOffset.UtcNow, Result = AttemptResult.PASS, Correct = true, GradingStatus = GradingStatus.LOCAL,
            });
        });

        var (student, _) = await factory.LoginAsync("hoa.040513");
        var s = (await student.GetFromJsonAsync<PracticeSessionDto>("/api/practice/session", ApiFactory.Json))!;
        Assert.Equal(new PracticePlanDto(SkillCode.SX, 3, SupportMode.SAMPLE), s.Plan);
        Assert.Equal((SkillCode.SX, 3), (s.FocusSkill!.Value, s.StartLevel));
        Assert.Equal((5, 1), (s.Assigned, s.Completed));
        // q-sx-1 bị ẩn; sx-3 là câu đầu vào em chưa làm; sx-2 là câu đầu vào đã làm → được luyện lại (kỹ năng kế hoạch đứng đầu).
        Assert.Equal(new[] { "q-nb-1", "q-nb-2", "q-yc-1", "sx-2" }, s.Questions.Select(q => q.Id).Order(StringComparer.Ordinal));
        Assert.Equal("sx-2", s.Questions[0].Id);
    }
}
