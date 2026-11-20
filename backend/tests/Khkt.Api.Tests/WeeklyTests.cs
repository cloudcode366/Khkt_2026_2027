using System.Net;
using System.Net.Http.Json;
using Khkt.Api.Data;
using Khkt.Api.Domain;
using Khkt.Api.Endpoints;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Khkt.Api.Tests;

/// <summary>Đồng hồ giả: <see cref="Fixed"/> = null thì theo giờ thật (để đăng nhập lấy token hợp lệ), đặt giá trị thì đứng yên.</summary>
public sealed class FakeClock : TimeProvider
{
    public DateTimeOffset? Fixed { get; set; }
    public override DateTimeOffset GetUtcNow() => Fixed ?? System.GetUtcNow();
}

/// <summary>Hàm thuần: bộ đếm lỗi, điểm tuần, luật sinh đề xuất.</summary>
public class WeeklyDomainTests
{
    private static readonly Dictionary<string, QuestionDto> Qs = new()
    {
        ["nb"] = new QuestionDto { Id = "nb", Type = QuestionType.MCQ, Skill = SkillCode.NB, Level = 1, Prompt = "?" },
        ["nn"] = new QuestionDto { Id = "nn", Type = QuestionType.MCQ, Skill = SkillCode.NN, Level = 1, Prompt = "?" },
    };

    private static AttemptDto A(string q, AttemptResult? r, params ErrorCode[] codes) => new()
    {
        Id = Guid.NewGuid().ToString("N"), StudentId = "s", QuestionId = q, Answer = new AttemptAnswer(),
        StartedAt = "", SubmittedAt = "", Result = r, ErrorCodes = [.. codes], GradingStatus = GradingStatus.LOCAL,
    };

    [Fact]
    public void ErrorCounter_CountsPerSkill_IgnoresOther_AndClimbsSupportLadder()
    {
        var attempts = Enumerable.Range(0, 3).Select(_ => A("nn", AttemptResult.FAIL, ErrorCode.B2, ErrorCode.OTHER))
            .Append(A("nb", AttemptResult.FAIL, ErrorCode.B2))
            .Append(A("nb", AttemptResult.FAIL, ErrorCode.A2, ErrorCode.A2)); // trùng mã trong một bài: tính 1
        var counts = ErrorCounter.Count(attempts, Qs, 3);

        Assert.Equal(new ErrorCount(SkillCode.NN, ErrorCode.B2, 3, true, SupportMode.IMAGE), counts[0]);
        Assert.Contains(new ErrorCount(SkillCode.NB, ErrorCode.B2, 1, false, SupportMode.TEXT), counts);
        Assert.Contains(new ErrorCount(SkillCode.NB, ErrorCode.A2, 1, false, SupportMode.TEXT), counts);
        Assert.DoesNotContain(counts, c => c.ErrorCode == ErrorCode.OTHER);

        Assert.Equal(SupportMode.TEXT, ErrorCounter.SupportFor(2, 3));
        Assert.Equal(SupportMode.KEYWORD, ErrorCounter.SupportFor(6, 3));
        Assert.Equal(SupportMode.SAMPLE, ErrorCounter.SupportFor(9, 3));
        Assert.Equal(SupportMode.SPEECH, ErrorCounter.SupportFor(30, 3));
    }

    [Fact]
    public void WeeklyScoring_CarriesSkillsWithoutAttemptsFromPreviousWeek()
    {
        var prev = new Dictionary<SkillCode, int?> { [SkillCode.NB] = 40, [SkillCode.YC] = 70 };
        var scores = WeeklyScoring.Score(new WeightedRatioScorer(), [A("nb", AttemptResult.PASS)], Qs, prev)!;
        Assert.Equal(100, scores[SkillCode.NB]); // có bài trong tuần → tính mới
        Assert.Equal(70, scores[SkillCode.YC]);  // không có bài → lấy tuần trước
        Assert.Null(scores[SkillCode.SX]);

        Assert.Null(WeeklyScoring.Score(new WeightedRatioScorer(), [], Qs, null));
    }

    private static WeeklySnapshotDto Snap(string id, params (SkillCode S, int V)[] scores) =>
        new(id, "2026-11-16", Skills.All.ToDictionary(s => s, s => scores.Any(x => x.S == s) ? scores.First(x => x.S == s).V : (int?)80), null);

    private static StudentWeekInput Student(string id, string name, WeeklySnapshotDto? snap, List<ErrorCount>? errors = null,
        StatusColor color = StatusColor.GREEN, StatusColor prev = StatusColor.GREEN) => new()
    {
        StudentId = id, FullName = name, Latest = snap, Errors = errors ?? [], Color = color, PreviousColor = prev,
        Status = new StudentStatusDto { StudentId = id, Color = color, Reason = "3 kỹ năng dưới 50" },
    };

    private static ProposalContext Ctx(List<StudentWeekInput> students, int size = 15, List<ExistingProposal>? existing = null) => new()
    {
        ClassName = "7A", ClassSize = size, TargetWeek = "2026-11-23", EvidenceWeek = "2026-11-16", Students = students, Existing = existing ?? [],
    };

    [Fact]
    public void WeeklyPlan_PicksWeakestSkill_CountLevelBySkillScore_SupportFromErrorCounter()
    {
        var binh = Student("hs-binh", "Trần Thị Bình", Snap("hs-binh", (SkillCode.NN, 45), (SkillCode.YC, 58)),
            [new ErrorCount(SkillCode.NN, ErrorCode.B2, 3, true, SupportMode.IMAGE)]) with
        { SkillResults = new() { [SkillCode.NN] = (4, 10) } };
        var an = Student("hs-an", "Nguyễn Văn An", Snap("hs-an", (SkillCode.SX, 65)));
        var gioi = Student("hs-huy", "Vũ Đức Huy", Snap("hs-huy", (SkillCode.LN, 75)));

        var ps = ProposalRules.Generate(Ctx([binh, an, gioi]), new WeeklyOptions());
        var plans = ps.Where(p => p.Kind == ProposalKind.WEEKLY_PLAN).ToList();
        Assert.Equal(3, plans.Count);

        var b = plans.Single(p => p.StudentIds[0] == "hs-binh");
        Assert.Equal((SkillCode.NN, 8, 1, SupportMode.IMAGE), (b.Data.Skill!.Value, b.Data.Count!.Value, b.Data.Level!.Value, b.Data.Support!.Value));
        Assert.Equal("Kế hoạch học tập tuần 23/11 cho em Trần Thị Bình", b.Title);
        Assert.Equal(
            "Tuần này, em Bình tập trung kỹ năng Hiểu nguyên nhân: 8 bài, độ khó bậc 1, hỗ trợ bằng hình ảnh. " +
            "Lý do: đây là kỹ năng em có điểm thấp nhất (45/100); tuần trước em làm đúng 4/10 bài ở kỹ năng này " +
            "và mắc lỗi B2 (nhầm nguyên nhân với diễn biến hoặc kết quả) 3 lần.", b.Body);

        var a = plans.Single(p => p.StudentIds[0] == "hs-an");
        Assert.Equal((SkillCode.SX, 6, 2, SupportMode.TEXT), (a.Data.Skill!.Value, a.Data.Count!.Value, a.Data.Level!.Value, a.Data.Support!.Value));
        Assert.Equal((5, 3), (plans.Single(p => p.StudentIds[0] == "hs-huy").Data.Count, plans.Single(p => p.StudentIds[0] == "hs-huy").Data.Level));

        // Chưa có điểm → không đề xuất gì.
        Assert.Empty(ProposalRules.Generate(Ctx([Student("hs-hoa", "Hoa", null)]), new WeeklyOptions()));
    }

    [Fact]
    public void SupportLevel_OnlyBelow50_AndNotesRejectedProposalOfLastWeek()
    {
        var cuong = Student("hs-cuong", "Lê Văn Cường", Snap("hs-cuong", (SkillCode.YC, 40), (SkillCode.NB, 48)));
        var ps = ProposalRules.Generate(Ctx([cuong]), new WeeklyOptions());
        var s = Assert.Single(ps, p => p.Kind == ProposalKind.SUPPORT_LEVEL);
        Assert.Equal(SkillCode.YC, s.Data.Skill);
        Assert.Equal("Em Cường có điểm năng lực 40/100 ở kỹ năng Xác định ý chính. Đề xuất đưa em về bậc 1, hỗ trợ bằng lời gợi ý, trong 1 tuần để em lấy lại tự tin.", s.Body);
        Assert.DoesNotContain(ProposalRules.RepeatedNote, s.Body);

        var rejected = new ExistingProposal(ProposalKind.SUPPORT_LEVEL, ["hs-cuong"], "2026-11-16", ProposalDecision.REJECTED, new ProposalData { Skill = SkillCode.YC });
        s = Assert.Single(ProposalRules.Generate(Ctx([cuong], existing: [rejected]), new WeeklyOptions()), p => p.Kind == ProposalKind.SUPPORT_LEVEL);
        Assert.EndsWith(ProposalRules.RepeatedNote, s.Body);
        Assert.True(s.Data.RepeatedFromLastWeek);

        // Tuần trước đề xuất kỹ năng khác, hoặc giáo viên chưa xử lý → không ghi chú.
        var otherSkill = rejected with { Data = new ProposalData { Skill = SkillCode.NB } };
        var pending = rejected with { Decision = ProposalDecision.PENDING };
        foreach (var e in new[] { otherSkill, pending })
            Assert.DoesNotContain(ProposalRules.RepeatedNote, ProposalRules.Generate(Ctx([cuong], existing: [e]), new WeeklyOptions()).Single(p => p.Kind == ProposalKind.SUPPORT_LEVEL).Body);

        var an = Student("hs-an", "An", Snap("hs-an", (SkillCode.YC, 50)));
        Assert.DoesNotContain(ProposalRules.Generate(Ctx([an]), new WeeklyOptions()), p => p.Kind == ProposalKind.SUPPORT_LEVEL);
    }

    [Fact]
    public void GroupReview_NeedsAtLeast3Students_And20PercentOfClass()
    {
        StudentWeekInput WithA2(string id, string name) =>
            Student(id, name, Snap(id), [new ErrorCount(SkillCode.NB, ErrorCode.A2, 1, false, SupportMode.TEXT)]);
        var three = new List<StudentWeekInput> { WithA2("s1", "Lê Văn Cường"), WithA2("s2", "Bùi Ngọc Khánh"), WithA2("s3", "Trịnh Minh Quân") };

        var g = Assert.Single(ProposalRules.Generate(Ctx(three, size: 15), new WeeklyOptions()), p => p.Kind == ProposalKind.GROUP_REVIEW);
        Assert.Equal(["s1", "s2", "s3"], g.StudentIds);
        Assert.Equal((ErrorCode.A2, 3), (g.Data.ErrorCode!.Value, g.Data.DueInDays!.Value));
        Assert.Equal("Giao bài ôn \"Trục thời gian ba lần kháng chiến\" cho 3 em", g.Title);
        Assert.Equal("3/15 em (20%) lớp 7A tuần trước nhầm mốc thời gian giữa ba lần kháng chiến (lỗi A2): Cường, Khánh, Quân. " +
                     "Đề xuất giao bài ôn \"Trục thời gian ba lần kháng chiến\" cho 3 em này, hạn trong 3 ngày.", g.Body);

        Assert.DoesNotContain(ProposalRules.Generate(Ctx(three, size: 16), new WeeklyOptions()), p => p.Kind == ProposalKind.GROUP_REVIEW); // 18,75%
        Assert.DoesNotContain(ProposalRules.Generate(Ctx(three[..2], size: 5), new WeeklyOptions()), p => p.Kind == ProposalKind.GROUP_REVIEW); // 2 em

        // Đã có bài ôn nhóm cùng mã lỗi trong tuần (dù nhóm khác) → không tạo nữa.
        var existing = new ExistingProposal(ProposalKind.GROUP_REVIEW, ["s1"], "2026-11-23", ProposalDecision.PENDING, new ProposalData { ErrorCode = ErrorCode.A2 });
        Assert.DoesNotContain(ProposalRules.Generate(Ctx(three, existing: [existing]), new WeeklyOptions()), p => p.Kind == ProposalKind.GROUP_REVIEW);
    }

    [Fact]
    public void MeetStudent_WhenRedTwoWeeksInARow_AndNoDuplicateInSameWeek()
    {
        var quan = Student("hs-quan", "Trịnh Minh Quân", Snap("hs-quan", (SkillCode.NB, 45)), color: StatusColor.RED, prev: StatusColor.RED);
        var m = Assert.Single(ProposalRules.Generate(Ctx([quan]), new WeeklyOptions()), p => p.Kind == ProposalKind.MEET_STUDENT);
        Assert.Equal("Em Quân ở mức 🔴 Cần hỗ trợ 2 tuần liền (3 kỹ năng dưới 50). Đề nghị thầy/cô gặp riêng em để tìm hiểu nguyên nhân và động viên em.", m.Body);

        Assert.DoesNotContain(ProposalRules.Generate(Ctx([quan with { PreviousColor = StatusColor.YELLOW }]), new WeeklyOptions()), p => p.Kind == ProposalKind.MEET_STUDENT);

        var same = new ExistingProposal(ProposalKind.MEET_STUDENT, ["hs-quan"], "2026-11-23", ProposalDecision.REJECTED, null);
        var plan = new ExistingProposal(ProposalKind.WEEKLY_PLAN, ["hs-quan"], "2026-11-23", ProposalDecision.PENDING, null);
        var again = ProposalRules.Generate(Ctx([quan], existing: [same, plan]), new WeeklyOptions());
        Assert.DoesNotContain(again, p => p.Kind is ProposalKind.MEET_STUDENT or ProposalKind.WEEKLY_PLAN);
        Assert.Contains(again, p => p.Kind == ProposalKind.SUPPORT_LEVEL);
    }
}

/// <summary>Chốt tuần, nút đánh giá lại, bộ đếm lỗi, số bài giao/làm, nhắc quá hạn — qua API và DB thật (InMemory).</summary>
public class WeeklyApiTests
{
    // Thứ Sáu 20/11/2026 10:00 và thứ Hai 23/11/2026 08:00 giờ VN.
    private static readonly DateTimeOffset Fri = new(2026, 11, 20, 3, 0, 0, TimeSpan.Zero);
    private static readonly DateTimeOffset Mon = new(2026, 11, 23, 1, 0, 0, TimeSpan.Zero);

    private static ApiFactory Unpinned(FakeClock clock, bool baseline = false) => new()
    {
        Time = clock,
        Settings = new() { ["Demo:CurrentWeek"] = "", ["Weekly:BaselineOnFirstRun"] = baseline ? "true" : "false" },
    };

    private static async Task AddAttemptAsync(ApiFactory f, string id, string student, string questionId, string submittedAtUtc,
        AttemptResult? result, params ErrorCode[] codes)
    {
        using var scope = f.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var at = DateTimeOffset.Parse(submittedAtUtc, System.Globalization.CultureInfo.InvariantCulture);
        db.Attempts.Add(new AttemptEntity
        {
            Id = id, StudentId = student, QuestionId = questionId, Answer = new AttemptAnswer { Text = "bài làm" },
            StartedAt = submittedAtUtc, SubmittedAt = submittedAtUtc, SubmittedAtUtc = at, ReceivedAt = at,
            Result = result, Correct = result is null ? null : result == AttemptResult.PASS,
            Rubric = result is null ? null : new RubricScore(3.5, 1, 0.5, 5),
            ErrorCodes = [.. codes], GradingStatus = GradingStatus.GRADED,
        });
        await db.SaveChangesAsync();
    }

    private static async Task<T> InScope<T>(ApiFactory f, Func<IServiceProvider, Task<T>> run)
    {
        using var scope = f.Services.CreateScope();
        return await run(scope.ServiceProvider);
    }

    private static Task<int> RunJobAsync(ApiFactory f) =>
        InScope(f, sp => sp.GetRequiredService<WeeklyService>().RunScheduledCloseAsync(CancellationToken.None));

    private static Task<List<ProposalEntity>> ProposalsAsync(ApiFactory f, string week) =>
        InScope(f, sp => sp.GetRequiredService<AppDbContext>().Proposals.AsNoTracking().Where(p => p.WeekStart == week).ToListAsync());

    [Fact]
    public async Task CloseWeek_UsesOnlyThatWeek_IsIdempotent_KeepsSeed_AndClearsTeacherOverrides()
    {
        var clock = new FakeClock();
        using var f = Unpinned(clock);
        var (teacher, _) = await f.LoginAsync("gv.lan");

        // Biên tuần theo giờ VN: 00:30 thứ Hai 16/11 thuộc tuần 16/11; 00:30 thứ Hai 23/11 thuộc tuần sau.
        await AddAttemptAsync(f, "hoa-1", "hs-hoa", "q-nb-1", "2026-11-15T17:30:00Z", AttemptResult.PASS);
        await AddAttemptAsync(f, "hoa-2", "hs-hoa", "q-nb-2", "2026-11-18T03:00:00Z", AttemptResult.PASS);
        await AddAttemptAsync(f, "hoa-3", "hs-hoa", "q-sx-1", "2026-11-19T03:00:00Z", AttemptResult.FAIL);
        await AddAttemptAsync(f, "hoa-4", "hs-hoa", "q-yc-1", "2026-11-22T17:30:00Z", AttemptResult.PASS);

        clock.Fixed = Fri; // giáo viên đổi màu trong tuần 16/11
        (await teacher.PutAsJsonAsync("/api/students/hs-an/status-override", new { color = "RED", reason = "Em đang ốm" })).EnsureSuccessStatusCode();

        clock.Fixed = Mon;
        Assert.Equal(1, await RunJobAsync(f));

        var snaps = await InScope(f, sp => sp.GetRequiredService<AppDbContext>().Snapshots.AsNoTracking().ToListAsync());
        var hoa = snaps.Single(s => s.StudentId == "hs-hoa");
        Assert.Equal(("2026-11-16", SnapshotSource.Weekly), (hoa.WeekStart, hoa.Source));
        Assert.Equal((100, 0, (int?)null), (hoa.Scores[SkillCode.NB], hoa.Scores[SkillCode.SX], hoa.Scores[SkillCode.YC]));
        Assert.Equal(3, hoa.Completed);
        Assert.Equal(SnapshotSource.Seed, snaps.Single(s => s.StudentId == "hs-an" && s.WeekStart == "2026-11-16").Source);

        var proposals = await ProposalsAsync(f, "2026-11-23");
        Assert.NotEmpty(proposals);
        Assert.Contains(proposals, p => p.Kind == ProposalKind.WEEKLY_PLAN && p.StudentIds.SequenceEqual(["hs-hoa"]));
        // Seed tuần 16/11: A2 ở Cường, Khánh, Quân, Linh = 4/15 em → bài ôn nhóm.
        var group = Assert.Single(proposals, p => p.Kind == ProposalKind.GROUP_REVIEW);
        Assert.Equal(ErrorCode.A2, group.Data!.ErrorCode);
        Assert.Equal(["hs-cuong", "hs-khanh", "hs-linh", "hs-quan"], group.StudentIds.Order(StringComparer.Ordinal));

        // Màu đổi tay bị xoá ở lần chốt tuần.
        var detail = (await teacher.GetFromJsonAsync<StudentDetail>("/api/students/hs-an/detail", ApiFactory.Json))!;
        Assert.Null(detail.Status.OverriddenByTeacher);

        // Chạy lại: không chốt lại, không sinh thêm.
        Assert.Equal(0, await RunJobAsync(f));
        Assert.Equal(proposals.Count, (await ProposalsAsync(f, "2026-11-23")).Count);
    }

    [Fact]
    public async Task Job_FirstRun_OnlyRecordsBaseline()
    {
        var clock = new FakeClock { Fixed = Mon };
        using var f = Unpinned(clock, baseline: true);
        Assert.Equal(0, await RunJobAsync(f));
        Assert.Empty(await ProposalsAsync(f, "2026-11-23"));
        var close = await InScope(f, sp => sp.GetRequiredService<AppDbContext>().WeeklyCloses.SingleAsync());
        Assert.Equal(("2026-11-16", true), (close.WeekStart, close.Baseline));

        // Tuần sau thì chốt thật.
        clock.Fixed = Mon.AddDays(7);
        Assert.Equal(1, await RunJobAsync(f));
        Assert.NotEmpty(await ProposalsAsync(f, "2026-11-30"));
    }

    [Fact]
    public async Task Reevaluate_TeacherOnly_UpdatesColors_KeepsOverride_NoDuplicateProposals()
    {
        using var f = new ApiFactory(); // tuần ghim 16/11
        var (teacher, _) = await f.LoginAsync("gv.lan");
        var (principal, _) = await f.LoginAsync("bgh.hung");
        var (student, _) = await f.LoginAsync("an.150313");

        Assert.Equal(HttpStatusCode.Forbidden, (await principal.PostAsync("/api/classes/class-7a/reevaluate", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await student.PostAsync("/api/classes/class-7a/reevaluate", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await teacher.PostAsync("/api/classes/class-khac/reevaluate", null)).StatusCode);

        await AddAttemptAsync(f, "hoa-1", "hs-hoa", "q-nb-1", "2026-11-17T03:00:00Z", AttemptResult.PASS);
        (await teacher.PutAsJsonAsync("/api/students/hs-an/status-override", new { color = "RED", reason = "Em đang ốm" })).EnsureSuccessStatusCode();

        var res = await teacher.PostAsync("/api/classes/class-7a/reevaluate", null);
        res.EnsureSuccessStatusCode();
        var r = (await res.Content.ReadFromJsonAsync<ReevaluateResult>(ApiFactory.Json))!;
        Assert.Equal(1, r.UpdatedStudents); // chỉ Hoa: điểm seed tuần 16/11 của các em khác giữ nguyên
        Assert.True(r.CreatedProposals > 0);
        StudentStatusDto Of(string id) => r.Dashboard.Rows.Single(x => x.Student.Id == id).Status;
        Assert.NotEqual(StatusColor.NO_DATA, Of("hs-hoa").Color);
        Assert.Equal(StatusColor.RED, Of("hs-an").OverriddenByTeacher?.Color);
        Assert.NotNull(r.Dashboard.OverdueProposals);

        var again = (await (await teacher.PostAsync("/api/classes/class-7a/reevaluate", null)).Content.ReadFromJsonAsync<ReevaluateResult>(ApiFactory.Json))!;
        Assert.Equal(0, again.CreatedProposals);

        // BGH: không thấy đề xuất chưa duyệt, không có số nhắc quá hạn.
        var bghProposals = (await principal.GetFromJsonAsync<List<ProposalDto>>("/api/classes/class-7a/proposals", ApiFactory.Json))!;
        Assert.DoesNotContain(bghProposals, p => p.Decision is ProposalDecision.PENDING or ProposalDecision.REJECTED);
        var bghRaw = await principal.GetStringAsync("/api/classes/class-7a/dashboard");
        Assert.DoesNotContain("overdueProposals", bghRaw);
    }

    [Fact]
    public async Task ErrorCounter_RecountsAfterTeacherFixesErrorCode_ButColorStays()
    {
        using var f = new ApiFactory();
        var (teacher, _) = await f.LoginAsync("gv.lan");
        for (var i = 1; i <= 3; i++)
            await AddAttemptAsync(f, $"an-w{i}", "hs-an", "q-nn-w1", $"2026-11-1{7 + i % 2}T04:00:00Z", AttemptResult.FAIL, ErrorCode.B2);

        var d = (await teacher.GetFromJsonAsync<StudentDetail>("/api/students/hs-an/detail", ApiFactory.Json))!;
        var b2 = d.ErrorCounts!.Single(e => e.Skill == SkillCode.NN && e.ErrorCode == ErrorCode.B2);
        Assert.Equal((4, true, SupportMode.IMAGE), (b2.Count, b2.Reached, b2.Support)); // 3 bài mới + 1 bài seed (q-nn-1 B2)
        var colorBefore = d.Status;
        var nnBefore = d.CurrentWeek!.Scores[SkillCode.NN];

        // Giáo viên sửa: 2 bài không phải lỗi B2 và điểm cao hơn.
        foreach (var id in new[] { "an-w1", "an-w2" })
            (await teacher.PutAsJsonAsync($"/api/attempts/{id}/review",
                new { rubric = new { content = 7, focus = 2, expression = 1 }, errorCodes = Array.Empty<string>() })).EnsureSuccessStatusCode();

        d = (await teacher.GetFromJsonAsync<StudentDetail>("/api/students/hs-an/detail", ApiFactory.Json))!;
        b2 = d.ErrorCounts!.Single(e => e.Skill == SkillCode.NN && e.ErrorCode == ErrorCode.B2);
        Assert.Equal((2, false), (b2.Count, b2.Reached));
        Assert.True(d.CurrentWeek!.Scores[SkillCode.NN] > nnBefore); // hồ sơ trong tuần tính lại ngay (K10)
        Assert.Equal(colorBefore, d.Status);                          // màu giữ tới lần chốt / đánh giá lại

        // Học sinh không xem được chi tiết (có bộ đếm lỗi).
        var (student, _) = await f.LoginAsync("an.150313");
        Assert.Equal(HttpStatusCode.Forbidden, (await student.GetAsync("/api/students/hs-an/detail")).StatusCode);
    }

    [Fact]
    public async Task AssignedAndCompleted_FollowApprovedPlan_GroupReview_AndAttempts()
    {
        var clock = new FakeClock();
        using var f = Unpinned(clock);
        var (teacher, _) = await f.LoginAsync("gv.lan");
        clock.Fixed = Mon;
        await RunJobAsync(f);
        var proposals = await ProposalsAsync(f, "2026-11-23");
        string Plan(string sid) => proposals.Single(p => p.Kind == ProposalKind.WEEKLY_PLAN && p.StudentIds[0] == sid).Id;

        // Chỉnh sửa kế hoạch của An: 4 bài. Số bài ngoài khoảng → 400.
        var bad = await teacher.PostAsJsonAsync($"/api/proposals/{Plan("hs-an")}/decision",
            new { decision = "EDITED", editedBody = "4 bài", editedPlan = new { count = 0 } });
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);
        var ok = await teacher.PostAsJsonAsync($"/api/proposals/{Plan("hs-an")}/decision",
            new { decision = "EDITED", editedBody = "Tuần này em An làm 4 bài.", editedPlan = new { count = 4, level = 2, support = "IMAGE" } });
        ok.EnsureSuccessStatusCode();
        Assert.Equal(new EditedPlan(4, 2, SupportMode.IMAGE), (await ok.Content.ReadFromJsonAsync<ProposalDto>(ApiFactory.Json))!.Data!.Edited);

        // Không áp dụng kế hoạch của Bình → giữ mặc định 10. Đồng ý bài ôn nhóm → Cường +1.
        (await teacher.PostAsJsonAsync($"/api/proposals/{Plan("hs-binh")}/decision", new { decision = "REJECTED" })).EnsureSuccessStatusCode();
        var group = proposals.Single(p => p.Kind == ProposalKind.GROUP_REVIEW).Id;
        (await teacher.PostAsJsonAsync($"/api/proposals/{group}/decision", new { decision = "ACCEPTED" })).EnsureSuccessStatusCode();
        var notPlan = proposals.First(p => p.Kind == ProposalKind.SUPPORT_LEVEL).Id;
        var planOnOther = await teacher.PostAsJsonAsync($"/api/proposals/{notPlan}/decision",
            new { decision = "EDITED", editedBody = "x", editedPlan = new { count = 3 } });
        Assert.Equal(HttpStatusCode.BadRequest, planOnOther.StatusCode);

        // An làm 3 bài trong tuần 23/11, 2 bài cùng một câu → đã làm 2.
        await AddAttemptAsync(f, "an-1", "hs-an", "q-nb-1", "2026-11-23T02:00:00Z", AttemptResult.PASS);
        await AddAttemptAsync(f, "an-2", "hs-an", "q-nb-1", "2026-11-23T03:00:00Z", AttemptResult.PASS);
        await AddAttemptAsync(f, "an-3", "hs-an", "q-yc-1", "2026-11-24T03:00:00Z", AttemptResult.FAIL, ErrorCode.B1);

        async Task<(int, int)> Progress(string sid)
        {
            var d = (await teacher.GetFromJsonAsync<StudentDetail>($"/api/students/{sid}/detail", ApiFactory.Json))!;
            return (d.Assigned, d.Completed);
        }
        Assert.Equal((4, 2), await Progress("hs-an"));
        Assert.Equal((10, 0), await Progress("hs-binh"));
        Assert.Equal((11, 0), await Progress("hs-cuong"));

        // Tuần sau (30/11) An chưa có kế hoạch mới được duyệt → vẫn theo kế hoạch hiệu lực gần nhất (4 bài).
        clock.Fixed = Mon.AddDays(7);
        Assert.Equal((4, 0), await Progress("hs-an"));
        Assert.Equal((10, 0), await Progress("hs-cuong"));
    }

    [Fact]
    public async Task SupportLevel_RejectedLastWeek_IsProposedAgainWithNote_AndMeetStudentAfterTwoRedWeeks()
    {
        var clock = new FakeClock();
        using var f = Unpinned(clock);
        var (teacher, _) = await f.LoginAsync("gv.lan");
        clock.Fixed = Mon;
        await RunJobAsync(f);
        var first = (await ProposalsAsync(f, "2026-11-23")).Single(p => p.Kind == ProposalKind.SUPPORT_LEVEL && p.StudentIds[0] == "hs-cuong");
        Assert.DoesNotContain(ProposalRules.RepeatedNote, first.Body);
        (await teacher.PostAsJsonAsync($"/api/proposals/{first.Id}/decision", new { decision = "REJECTED", rejectReason = "Đề xuất chưa hợp lý" })).EnsureSuccessStatusCode();

        clock.Fixed = Mon.AddDays(7); // chốt tuần 23/11: Cường không làm bài → điểm giữ như tuần trước (vẫn < 50)
        Assert.Equal(1, await RunJobAsync(f));
        var next = await ProposalsAsync(f, "2026-11-30");
        var again = next.Single(p => p.Kind == ProposalKind.SUPPORT_LEVEL && p.StudentIds[0] == "hs-cuong");
        Assert.Equal(first.Data!.Skill, again.Data!.Skill);
        Assert.EndsWith(ProposalRules.RepeatedNote, again.Body);
        Assert.Contains(next, p => p.Kind == ProposalKind.MEET_STUDENT && p.StudentIds[0] == "hs-cuong");
    }

    [Fact]
    public async Task Dashboard_RemindsProposalsPendingOver3Days_TeacherOnly()
    {
        var clock = new FakeClock();
        using var f = new ApiFactory { Time = clock };
        var (teacher, _) = await f.LoginAsync("gv.lan");
        var (principal, _) = await f.LoginAsync("bgh.hung");
        // Seed: prop-1 tạo 5 ngày trước, prop-4 2 ngày trước, prop-2/3 1 ngày trước, prop-5 hôm nay (đều PENDING).
        var created = await InScope(f, sp => sp.GetRequiredService<AppDbContext>().Proposals.AsNoTracking().ToDictionaryAsync(p => p.Id, p => p.CreatedAt));

        async Task<int?> Overdue(HttpClient c) => (await c.GetFromJsonAsync<ClassDashboard>("/api/classes/class-7a/dashboard", ApiFactory.Json))!.OverdueProposals;
        clock.Fixed = created["prop-4"].AddDays(3).AddMinutes(-1);
        Assert.Equal(1, await Overdue(teacher));
        clock.Fixed = created["prop-4"].AddDays(3).AddMinutes(1);
        Assert.Equal(2, await Overdue(teacher));
        Assert.Null(await Overdue(principal));

        (await teacher.PostAsJsonAsync("/api/proposals/prop-1/decision", new { decision = "ACCEPTED" })).EnsureSuccessStatusCode();
        Assert.Equal(1, await Overdue(teacher));
    }
}
