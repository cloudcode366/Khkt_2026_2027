using Khkt.Api.Data;
using Khkt.Api.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Khkt.Api.Endpoints;

/// <summary>
/// Điểm tuần, số bài được giao / đã làm (K17), màu theo tuần, bộ đếm lỗi và sinh đề xuất theo luật.
/// Design: .trellis/tasks/11-20-weekly-adaptive/design.md.
/// </summary>
public sealed class WeeklyService(AppDbContext db, ISkillScorer scorer, WeekClock clock, IOptions<WeeklyOptions> options, ILogger<WeeklyService> log)
{
    private WeeklyOptions O => options.Value;

    public sealed record WeekResult(int Snapshots, int Proposals);

    private static bool IsApproved(ProposalEntity p) => p.Decision is ProposalDecision.ACCEPTED or ProposalDecision.EDITED;

    private async Task<Dictionary<string, QuestionDto>> QuestionsAsync(CancellationToken ct) =>
        await db.Questions.AsNoTracking().ToDictionaryAsync(q => q.Id, q => q.Data, ct);

    /// <summary>Bài nộp trong tuần (thứ Hai 00:00 → Chủ nhật 23:59 giờ VN).</summary>
    public async Task<List<AttemptEntity>> AttemptsInWeekAsync(IReadOnlyCollection<string> studentIds, string week, CancellationToken ct)
    {
        var (start, end) = WeekClock.WeekRangeUtc(week);
        return await db.Attempts.AsNoTracking()
            .Where(a => studentIds.Contains(a.StudentId) && a.SubmittedAtUtc >= start && a.SubmittedAtUtc < end)
            .ToListAsync(ct);
    }

    private async Task<List<ProposalEntity>> ProposalsOfAsync(IReadOnlyCollection<string> studentIds, CancellationToken ct)
    {
        var all = await db.Proposals.AsNoTracking().ToListAsync(ct);
        return all.Where(p => p.StudentIds.Any(studentIds.Contains)).ToList();
    }

    /// <summary>
    /// K17. Được giao tuần T = số bài của kế hoạch tuần đang hiệu lực (đã duyệt, mới nhất có tuần ≤ T; ưu tiên bản giáo viên
    /// chỉnh) hoặc <c>Weekly:DefaultAssigned</c>; +1 cho mỗi bài ôn nhóm đã duyệt của tuần T. Đã làm = số câu hỏi khác nhau
    /// nộp trong tuần T. Tuần có số liệu seed (week_progress) thì giữ số được giao của seed, số đã làm lấy số lớn hơn
    /// giữa seed và bài thật (học sinh vẫn làm bài trên dữ liệu demo).
    /// </summary>
    public async Task<Dictionary<string, (int Assigned, int Completed)>> ProgressAsync(IReadOnlyCollection<string> studentIds, string week, CancellationToken ct)
    {
        var seedRows = await db.WeekProgress.AsNoTracking().Where(p => studentIds.Contains(p.StudentId) && p.WeekStart == week).ToListAsync(ct);
        var attempts = await AttemptsInWeekAsync(studentIds, week, ct);
        var proposals = (await ProposalsOfAsync(studentIds, ct)).Where(IsApproved).ToList();

        return studentIds.Distinct().ToDictionary(id => id, id =>
        {
            var completed = attempts.Where(a => a.StudentId == id).Select(a => a.QuestionId).Distinct().Count();
            if (seedRows.FirstOrDefault(r => r.StudentId == id) is { } seed) return (seed.Assigned, Math.Max(seed.Completed, completed));
            var plan = EffectivePlan(proposals, id, week);
            var assigned = (plan is null ? O.DefaultAssigned : PlanCount(plan)!.Value)
                + proposals.Count(p => p.Kind == ProposalKind.GROUP_REVIEW && p.StudentIds.Contains(id) && p.EffectiveWeek == week);
            return (assigned, completed);
        });
    }

    private static int? PlanCount(ProposalEntity p) => p.Data?.Edited?.Count ?? p.Data?.Count;

    /// <summary>
    /// Kế hoạch tuần đang hiệu lực của học sinh ở tuần <paramref name="week"/> (K17): WEEKLY_PLAN đã duyệt, có số bài,
    /// tuần ≤ T, mới nhất. <paramref name="approved"/> phải là các đề xuất đã duyệt.
    /// </summary>
    private static ProposalEntity? EffectivePlan(IEnumerable<ProposalEntity> approved, string studentId, string week) =>
        approved
            .Where(p => p.Kind == ProposalKind.WEEKLY_PLAN && p.StudentIds.Contains(studentId)
                && string.CompareOrdinal(p.EffectiveWeek, week) <= 0 && PlanCount(p) is not null)
            .OrderByDescending(p => p.EffectiveWeek, StringComparer.Ordinal).ThenByDescending(p => p.CreatedAt)
            .FirstOrDefault();

    /// <summary>Kế hoạch tuần đang hiệu lực (cùng quy tắc với số bài được giao ở <see cref="ProgressAsync"/>), null nếu chưa có.</summary>
    public async Task<ProposalEntity?> EffectivePlanAsync(string studentId, string week, CancellationToken ct) =>
        EffectivePlan((await ProposalsOfAsync([studentId], ct)).Where(IsApproved), studentId, week);

    /// <summary>
    /// Màu của tuần <paramref name="week"/>: từ lịch sử điểm ≤ tuần đó, số bài giao/làm lưu cùng điểm tuần mới nhất
    /// (hoặc week_progress của seed), cộng màu giáo viên đổi trong đúng tuần đó.
    /// </summary>
    public async Task<Dictionary<string, StudentStatusDto>> StatusesAsync(IReadOnlyCollection<string> studentIds, string week, CancellationToken ct)
    {
        var snapshots = (await db.Snapshots.AsNoTracking().Where(s => studentIds.Contains(s.StudentId)).ToListAsync(ct))
            .Where(s => string.CompareOrdinal(s.WeekStart, week) <= 0).ToList();
        var progress = await db.WeekProgress.AsNoTracking().Where(p => studentIds.Contains(p.StudentId)).ToListAsync(ct);
        var overrides = await db.StatusOverrides.AsNoTracking().Where(o => studentIds.Contains(o.StudentId) && o.WeekStart == week).ToListAsync(ct);

        return studentIds.Distinct().ToDictionary(id => id, id =>
        {
            var mine = snapshots.Where(s => s.StudentId == id).ToList();
            var latest = mine.OrderByDescending(s => s.WeekStart, StringComparer.Ordinal).FirstOrDefault();
            var seed = latest is null ? null : progress.FirstOrDefault(p => p.StudentId == id && p.WeekStart == latest.WeekStart);
            var status = StatusRules.Compute(id, mine.Select(s => s.ToDto()), latest?.Assigned ?? seed?.Assigned, latest?.Completed ?? seed?.Completed);
            // Màu GV đổi chỉ giữ tới lần chốt tuần kế tiếp.
            var o = overrides.FirstOrDefault(x => x.StudentId == id);
            return o is null ? status : status with { OverriddenByTeacher = new TeacherOverride(o.Color, o.Reason) };
        });
    }

    /// <summary>
    /// Ghi điểm tuần <paramref name="week"/> cho các học sinh. Không ghi đè điểm seed (dữ liệu demo) và điểm đã chốt (WEEKLY);
    /// ghi đè điểm đầu vào (PLACEMENT) và điểm của nút đánh giá lại (MANUAL). Trả số học sinh được ghi.
    /// </summary>
    private async Task<int> WriteWeekAsync(IReadOnlyCollection<string> studentIds, string week, string source, CancellationToken ct)
    {
        var snapshots = await db.Snapshots.Where(s => studentIds.Contains(s.StudentId)).ToListAsync(ct);
        var attempts = (await AttemptsInWeekAsync(studentIds, week, ct)).Where(a => a.Result != null).ToList();
        var questions = await QuestionsAsync(ct);
        var progress = await ProgressAsync(studentIds, week, ct);

        var written = 0;
        foreach (var id in studentIds.Distinct())
        {
            var current = snapshots.FirstOrDefault(s => s.StudentId == id && s.WeekStart == week);
            if (current?.Source is SnapshotSource.Seed or SnapshotSource.Weekly) continue;
            var previous = snapshots
                .Where(s => s.StudentId == id && string.CompareOrdinal(s.WeekStart, week) < 0)
                .OrderByDescending(s => s.WeekStart, StringComparer.Ordinal).FirstOrDefault();
            var scores = WeeklyScoring.Score(scorer, attempts.Where(a => a.StudentId == id).Select(a => a.ToDto(false)), questions, previous?.Scores);
            if (scores is null) continue;

            if (current is null)
            {
                current = new WeeklySnapshotEntity { StudentId = id, WeekStart = week };
                db.Snapshots.Add(current);
            }
            current.Scores = scores;
            current.Average = StatusRules.AverageScore(scores);
            current.Source = source;
            (current.Assigned, current.Completed) = progress[id];
            written++;
        }
        await db.SaveChangesAsync(ct);
        return written;
    }

    /// <summary>Sinh đề xuất cho tuần <paramref name="targetWeek"/>, số liệu lấy từ tuần <paramref name="evidenceWeek"/>. Trả số đề xuất mới.</summary>
    public async Task<int> GenerateProposalsAsync(ClassEntity cls, string targetWeek, string evidenceWeek, CancellationToken ct)
    {
        var ids = cls.StudentIds;
        var students = await db.Users.AsNoTracking().Where(u => ids.Contains(u.Id) && u.Role == Role.STUDENT).ToListAsync(ct);
        var snapshots = (await db.Snapshots.AsNoTracking().Where(s => ids.Contains(s.StudentId)).ToListAsync(ct))
            .Where(s => string.CompareOrdinal(s.WeekStart, targetWeek) <= 0).ToList();
        var attempts = await AttemptsInWeekAsync(ids, evidenceWeek, ct);
        var questions = await QuestionsAsync(ct);
        var colors = await StatusesAsync(ids, evidenceWeek, ct);
        var previousColors = await StatusesAsync(ids, WeekClock.AddWeeks(evidenceWeek, -1), ct);
        var existing = (await ProposalsOfAsync(ids, ct))
            .Select(p => new ExistingProposal(p.Kind, p.StudentIds, p.EffectiveWeek, p.Decision, p.Data)).ToList();

        var inputs = students.Select(u =>
        {
            var mine = attempts.Where(a => a.StudentId == u.Id).Select(a => a.ToDto(false)).ToList();
            var results = mine
                .Where(a => a.Result is not null && questions.ContainsKey(a.QuestionId))
                .GroupBy(a => questions[a.QuestionId].Skill)
                .ToDictionary(g => g.Key, g => (g.Count(a => a.Result == AttemptResult.PASS), g.Count()));
            return new StudentWeekInput
            {
                StudentId = u.Id,
                FullName = u.FullName,
                Latest = snapshots.Where(s => s.StudentId == u.Id).OrderByDescending(s => s.WeekStart, StringComparer.Ordinal).FirstOrDefault()?.ToDto(),
                Errors = ErrorCounter.Count(mine, questions, O.SameErrorThreshold),
                SkillResults = results,
                Status = colors[u.Id],
                Color = StatusRules.EffectiveColor(colors[u.Id]),
                PreviousColor = StatusRules.EffectiveColor(previousColors[u.Id]),
            };
        }).OrderBy(s => cls.StudentIds.IndexOf(s.StudentId)).ToList();

        var created = ProposalRules.Generate(new ProposalContext
        {
            ClassName = cls.Name,
            ClassSize = cls.StudentIds.Count,
            TargetWeek = targetWeek,
            EvidenceWeek = evidenceWeek,
            Students = inputs,
            Existing = existing,
        }, O);

        var now = clock.Now;
        db.Proposals.AddRange(created.Select(p => new ProposalEntity
        {
            Id = $"prop-{Guid.NewGuid():N}",
            Kind = p.Kind,
            StudentIds = p.StudentIds,
            Title = p.Title,
            Body = p.Body,
            CreatedAt = now,
            Decision = ProposalDecision.PENDING,
            WeekStart = targetWeek,
            Data = p.Data,
        }));
        await db.SaveChangesAsync(ct);
        return created.Count;
    }

    /// <summary>
    /// Chốt tuần <paramref name="week"/> cho một lớp: ghi điểm WEEKLY, sinh đề xuất cho tuần kế tiếp, xoá màu giáo viên đổi
    /// (giữ tới lần chốt tuần kế tiếp), ghi mốc. Gọi lại cho cùng tuần thì không làm gì.
    /// </summary>
    public async Task<WeekResult?> CloseWeekAsync(ClassEntity cls, string week, CancellationToken ct)
    {
        if (await db.WeeklyCloses.AnyAsync(c => c.ClassId == cls.Id && c.WeekStart == week, ct)) return null;

        var snapshots = await WriteWeekAsync(cls.StudentIds, week, SnapshotSource.Weekly, ct);
        // Sinh đề xuất TRƯỚC khi xoá màu đổi tay để luật "🔴 hai tuần liền" dùng đúng màu hiệu lực của tuần vừa chốt.
        var proposals = await GenerateProposalsAsync(cls, WeekClock.AddWeeks(week, 1), week, ct);

        var overrides = (await db.StatusOverrides.Where(o => cls.StudentIds.Contains(o.StudentId)).ToListAsync(ct))
            .Where(o => string.CompareOrdinal(o.WeekStart, week) <= 0).ToList();
        db.StatusOverrides.RemoveRange(overrides);
        db.WeeklyCloses.Add(new WeeklyCloseEntity { ClassId = cls.Id, WeekStart = week, ClosedAt = clock.Now, ProposalsCreated = proposals });
        await db.SaveChangesAsync(ct);
        return new WeekResult(snapshots, proposals);
    }

    /// <summary>Việc của job: chốt tuần trước (theo WeekClock) cho mọi lớp chưa chốt. Trả số lớp đã chốt.</summary>
    public async Task<int> RunScheduledCloseAsync(CancellationToken ct)
    {
        var week = WeekClock.AddWeeks(clock.CurrentWeek, -1);
        var closed = 0;
        foreach (var cls in await db.Classes.AsNoTracking().ToListAsync(ct))
        {
            if (await db.WeeklyCloses.AnyAsync(c => c.ClassId == cls.Id && c.WeekStart == week, ct)) continue;
            if (O.BaselineOnFirstRun && !await db.WeeklyCloses.AnyAsync(c => c.ClassId == cls.Id, ct))
            {
                db.WeeklyCloses.Add(new WeeklyCloseEntity { ClassId = cls.Id, WeekStart = week, ClosedAt = clock.Now, Baseline = true });
                await db.SaveChangesAsync(ct);
                log.LogInformation("Lớp {Class}: ghi mốc chốt tuần đầu tiên {Week} (không chốt điểm, không sinh đề xuất).", cls.Name, week);
                continue;
            }
            var r = await CloseWeekAsync(cls, week, ct);
            if (r is null) continue;
            closed++;
            log.LogInformation("Lớp {Class}: đã chốt tuần {Week} ({Snapshots} học sinh), sinh {Proposals} đề xuất.", cls.Name, week, r.Snapshots, r.Proposals);
        }
        return closed;
    }

    /// <summary>Nút "Đánh giá lại": ghi điểm MANUAL tuần hiện tại, sinh đề xuất tuần hiện tại nếu chưa có. Không xoá màu đổi tay.</summary>
    public async Task<WeekResult> ReevaluateAsync(ClassEntity cls, CancellationToken ct)
    {
        var week = clock.CurrentWeek;
        var snapshots = await WriteWeekAsync(cls.StudentIds, week, SnapshotSource.Manual, ct);
        var proposals = await GenerateProposalsAsync(cls, week, week, ct);
        return new WeekResult(snapshots, proposals);
    }

    /// <summary>Bộ đếm lỗi của học sinh trong tuần (chỉ giáo viên / BGH xem).</summary>
    public async Task<List<ErrorCount>> ErrorCountsAsync(string studentId, string week, CancellationToken ct)
    {
        var attempts = await AttemptsInWeekAsync([studentId], week, ct);
        return ErrorCounter.Count(attempts.Select(a => a.ToDto(false)), await QuestionsAsync(ct), O.SameErrorThreshold);
    }

    /// <summary>Hồ sơ "trong tuần" (K10): điểm kỹ năng tính trực tiếp từ bài làm tuần hiện tại, không lưu, đổi ngay khi GV sửa điểm.</summary>
    public async Task<LiveWeekProfile> LiveWeekAsync(string studentId, string week, CancellationToken ct)
    {
        var attempts = (await AttemptsInWeekAsync([studentId], week, ct)).Where(a => a.Result != null).ToList();
        var scores = scorer.Score(attempts.Select(a => a.ToDto(false)), await QuestionsAsync(ct));
        return new LiveWeekProfile(week, Skills.All.ToDictionary(s => s, s => scores.GetValueOrDefault(s)), attempts.Count);
    }

    /// <summary>K18: số đề xuất của lớp chưa xử lý quá <c>Weekly:ReminderDays</c> ngày.</summary>
    public async Task<int> OverdueProposalsAsync(ClassEntity cls, CancellationToken ct)
    {
        var cutoff = clock.Now.AddDays(-O.ReminderDays);
        return (await ProposalsOfAsync(cls.StudentIds, ct)).Count(p => p.Decision == ProposalDecision.PENDING && p.CreatedAt <= cutoff);
    }
}

/// <summary>Hồ sơ năng lực trong tuần (tạm tính, chưa phải điểm tuần): kỹ năng chưa có bài nào thì null.</summary>
public sealed record LiveWeekProfile(string WeekStart, Dictionary<SkillCode, int?> Scores, int AttemptCount);

/// <summary>Job nền chốt điểm tuần mỗi sáng thứ Hai (kiểm tra định kỳ, idempotent theo bảng weekly_closes).</summary>
public sealed class WeeklyCloseService(IServiceScopeFactory scopes, IOptions<WeeklyOptions> options, TimeProvider time, ILogger<WeeklyCloseService> log)
    : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var interval = options.Value.CheckInterval;
        if (interval <= TimeSpan.Zero) interval = TimeSpan.FromMinutes(15);
        using var timer = new PeriodicTimer(interval, time);
        do
        {
            try
            {
                using var scope = scopes.CreateScope();
                await scope.ServiceProvider.GetRequiredService<WeeklyService>().RunScheduledCloseAsync(stoppingToken);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                log.LogError(ex, "Chốt điểm tuần thất bại, sẽ thử lại ở lần kiểm tra sau.");
            }
        } while (await timer.WaitForNextTickAsync(stoppingToken));
    }
}
