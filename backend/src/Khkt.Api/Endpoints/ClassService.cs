using Khkt.Api.Data;
using Khkt.Api.Domain;
using Microsoft.EntityFrameworkCore;

namespace Khkt.Api.Endpoints;

public sealed record DashboardRow(UserDto Student, StudentStatusDto Status);
public sealed record ClassDashboard(ClassRoomDto ClassRoom, string WeekStart, int WeekNumber, List<DashboardRow> Rows);
public sealed record AttemptView(AttemptDto Attempt, QuestionDto Question);
public sealed record ReviewItem(AttemptDto Attempt, QuestionDto Question, UserDto Student);

public sealed record StudentDetail(
    UserDto Student,
    StudentStatusDto Status,
    List<WeeklySnapshotDto> History,
    Dictionary<SkillCode, Trend?> SkillTrends,
    int Assigned,
    int Completed,
    List<AttemptView> Attempts,
    List<ProposalDto> ApprovedComments);

public sealed record OverrideRequest(StatusColor Color, string? Reason);

/// <summary>Bảng theo dõi lớp, chi tiết học sinh, đổi màu, danh sách cần xem lại — hành vi giống apps/web/src/api/mock.</summary>
public sealed class ClassService(AppDbContext db, AccessService access, WeekClock clock)
{
    /// <summary>Độ dài tối đa lý do đổi màu (một dòng ngắn). Web dùng cùng giới hạn.</summary>
    public const int MaxReasonLength = 500;

    public async Task<List<ClassRoomDto>> ListClassesAsync(UserEntity actor, CancellationToken ct)
    {
        // Học sinh không cần danh sách lớp (có mã các bạn cùng lớp).
        if (!AccessService.IsStaff(actor)) throw ApiException.Forbidden();
        var classes = await db.Classes.AsNoTracking().ToListAsync(ct);
        return classes.Where(c => actor.ClassIds.Contains(c.Id)).Select(c => c.ToDto()).ToList();
    }

    private async Task<List<WeeklySnapshotDto>> HistoryOfAsync(IReadOnlyCollection<string> studentIds, CancellationToken ct)
    {
        var week = clock.CurrentWeek;
        var rows = await db.Snapshots.AsNoTracking().Where(s => studentIds.Contains(s.StudentId)).ToListAsync(ct);
        return rows.Where(s => string.CompareOrdinal(s.WeekStart, week) <= 0).Select(s => s.ToDto()).ToList();
    }

    private async Task<Dictionary<string, StudentStatusDto>> StatusesAsync(IReadOnlyCollection<string> studentIds, CancellationToken ct)
    {
        var week = clock.CurrentWeek;
        var history = await HistoryOfAsync(studentIds, ct);
        var progress = await db.WeekProgress.AsNoTracking().Where(p => studentIds.Contains(p.StudentId) && p.WeekStart == week).ToListAsync(ct);
        var overrides = await db.StatusOverrides.AsNoTracking().Where(o => studentIds.Contains(o.StudentId) && o.WeekStart == week).ToListAsync(ct);

        return studentIds.ToDictionary(id => id, id =>
        {
            var p = progress.FirstOrDefault(x => x.StudentId == id);
            var status = StatusRules.Compute(id, history.Where(h => h.StudentId == id), p?.Assigned, p?.Completed);
            // Màu GV đổi chỉ giữ tới lần đánh giá lại tuần sau.
            var o = overrides.FirstOrDefault(x => x.StudentId == id);
            return o is null ? status : status with { OverriddenByTeacher = new TeacherOverride(o.Color, o.Reason) };
        });
    }

    public async Task<ClassDashboard> GetDashboardAsync(UserEntity actor, string classId, CancellationToken ct)
    {
        var cls = await access.RequireClass(actor, classId, ct);
        var students = await db.Users.AsNoTracking().Where(u => cls.StudentIds.Contains(u.Id)).ToListAsync(ct);
        var statuses = await StatusesAsync(cls.StudentIds, ct);
        var rows = students.Select(s => new DashboardRow(s.ToDto(), statuses[s.Id])).ToList();
        rows.Sort((a, b) => StatusRules.Compare(a.Status, b.Status));

        var week = clock.CurrentWeek;
        var weeks = await db.Snapshots.AsNoTracking().Where(s => cls.StudentIds.Contains(s.StudentId)).Select(s => s.WeekStart).Distinct().ToListAsync(ct);
        var weekNumber = weeks.Count(w => string.CompareOrdinal(w, week) < 0) + 1;
        return new ClassDashboard(cls.ToDto(), week, weekNumber, rows);
    }

    public async Task<StudentDetail> GetStudentDetailAsync(UserEntity actor, string studentId, CancellationToken ct)
    {
        if (!AccessService.IsStaff(actor)) throw ApiException.Forbidden();
        await access.RequireCanSeeStudent(actor, studentId, ct);
        var student = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == studentId && u.Role == Role.STUDENT, ct)
            ?? throw ApiException.NotFound("Không tìm thấy học sinh.");

        var history = StatusRules.SortHistoryDesc(await HistoryOfAsync([studentId], ct));
        history.Reverse(); // cũ → mới
        var status = (await StatusesAsync([studentId], ct))[studentId];
        var progress = await db.WeekProgress.AsNoTracking().FirstOrDefaultAsync(p => p.StudentId == studentId && p.WeekStart == clock.CurrentWeek, ct);

        var attempts = await db.Attempts.AsNoTracking().Where(a => a.StudentId == studentId).OrderByDescending(a => a.SubmittedAtUtc).ToListAsync(ct);
        var qIds = attempts.Select(a => a.QuestionId).Distinct().ToList();
        var questions = await db.Questions.AsNoTracking().Where(q => qIds.Contains(q.Id)).ToDictionaryAsync(q => q.Id, q => q.Data, ct);

        var proposals = await db.Proposals.AsNoTracking()
            .Where(p => p.Kind == ProposalKind.AI_COMMENT && (p.Decision == ProposalDecision.ACCEPTED || p.Decision == ProposalDecision.EDITED))
            .ToListAsync(ct);

        return new StudentDetail(
            student.ToDto(),
            status,
            history,
            StatusRules.SkillTrends(history),
            progress?.Assigned ?? 0,
            progress?.Completed ?? 0,
            attempts.Where(a => questions.ContainsKey(a.QuestionId)).Select(a => new AttemptView(a.ToDto(true), questions[a.QuestionId])).ToList(),
            proposals.Where(p => p.StudentIds.Contains(studentId)).OrderBy(p => p.CreatedAt).Select(p => p.ToDto()).ToList());
    }

    public async Task OverrideStatusAsync(UserEntity actor, string studentId, OverrideRequest body, CancellationToken ct)
    {
        await access.RequireTeacherOfStudent(actor, studentId, ct);
        var reason = body.Reason?.Trim();
        if (string.IsNullOrEmpty(reason)) throw ApiException.BadRequest("Cần nhập lý do đổi màu.");
        if (reason.Length > MaxReasonLength) throw ApiException.BadRequest($"Lý do quá dài (tối đa {MaxReasonLength} ký tự).");

        var existing = await db.StatusOverrides.FirstOrDefaultAsync(o => o.StudentId == studentId, ct);
        if (existing is null)
        {
            existing = new StatusOverrideEntity { StudentId = studentId, Reason = reason, WeekStart = clock.CurrentWeek, TeacherId = actor.Id };
            db.StatusOverrides.Add(existing);
        }
        existing.Color = body.Color;
        existing.Reason = reason;
        existing.WeekStart = clock.CurrentWeek;
        existing.TeacherId = actor.Id;
        existing.CreatedAt = clock.Now;
        await db.SaveChangesAsync(ct);
    }

    public async Task ClearOverrideAsync(UserEntity actor, string studentId, CancellationToken ct)
    {
        await access.RequireTeacherOfStudent(actor, studentId, ct);
        await db.StatusOverrides.Where(o => o.StudentId == studentId).ExecuteDeleteSafeAsync(db, ct);
    }

    /// <summary>Câu viết/nói AI đã chấm (hoặc máy nghe không rõ) mà giáo viên chưa xem. NEEDS_REVIEW lên đầu, rồi bài cũ trước.</summary>
    public async Task<List<ReviewItem>> ListPendingReviewsAsync(UserEntity actor, string classId, CancellationToken ct)
    {
        AccessService.RequireRole(actor, Role.TEACHER);
        var cls = await access.RequireClass(actor, classId, ct);
        var attempts = await db.Attempts.AsNoTracking()
            .Where(a => cls.StudentIds.Contains(a.StudentId) && (a.GradingStatus == GradingStatus.GRADED || a.GradingStatus == GradingStatus.NEEDS_REVIEW))
            .ToListAsync(ct);
        var qIds = attempts.Select(a => a.QuestionId).Distinct().ToList();
        var questions = await db.Questions.AsNoTracking().Where(q => qIds.Contains(q.Id)).ToDictionaryAsync(q => q.Id, q => q.Data, ct);
        var students = await db.Users.AsNoTracking().Where(u => cls.StudentIds.Contains(u.Id)).ToDictionaryAsync(u => u.Id, ct);

        return attempts
            .Where(a => questions.TryGetValue(a.QuestionId, out var q) && q.Type is QuestionType.WRITE or QuestionType.SPEAK)
            .OrderBy(a => a.GradingStatus == GradingStatus.NEEDS_REVIEW ? 0 : 1)
            .ThenBy(a => a.SubmittedAtUtc)
            .Select(a => new ReviewItem(a.ToDto(true), questions[a.QuestionId], students[a.StudentId].ToDto()))
            .ToList();
    }
}

internal static class QueryExtensions
{
    /// <summary>ExecuteDelete không chạy trên provider InMemory (test) → xoá qua change tracker.</summary>
    public static async Task ExecuteDeleteSafeAsync<T>(this IQueryable<T> query, AppDbContext db, CancellationToken ct) where T : class
    {
        db.RemoveRange(await query.ToListAsync(ct));
        await db.SaveChangesAsync(ct);
    }
}
