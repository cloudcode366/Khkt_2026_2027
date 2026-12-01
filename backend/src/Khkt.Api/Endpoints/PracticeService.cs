using Khkt.Api.Data;
using Khkt.Api.Domain;
using Microsoft.EntityFrameworkCore;

namespace Khkt.Api.Endpoints;

/// <summary>
/// Phiên luyện tập của học sinh (GET /api/practice/session). Số bài giao/đã làm và kế hoạch hiệu lực dùng chung quy tắc K17
/// của <see cref="WeeklyService"/>. Design: .trellis/tasks/11-22-question-bank-practice/design.md.
/// </summary>
public sealed class PracticeService(AppDbContext db, WeeklyService weekly, WeekClock clock, IConfiguration config)
{
    public async Task<PracticeSessionDto> GetSessionAsync(UserEntity actor, CancellationToken ct)
    {
        if (actor.Role != Role.STUDENT) throw ApiException.Forbidden("Chỉ học sinh mới có bài luyện tập.");
        var week = clock.CurrentWeek;
        var (assigned, completed) = (await weekly.ProgressAsync([actor.Id], week, ct))[actor.Id];

        var planEntity = await weekly.EffectivePlanAsync(actor.Id, week, ct);
        var plan = planEntity?.Data is { } d
            ? new PracticePlanDto(d.Skill, PracticeSelection.ClampLevel(d.Edited?.Level ?? d.Level ?? 1), d.Edited?.Support ?? d.Support)
            : null;

        SkillCode? focus;
        int level;
        if (plan is not null)
        {
            (focus, level) = (plan.Skill, plan.Level);
        }
        else
        {
            // Chưa có kế hoạch: kỹ năng yếu nhất theo điểm tuần gần nhất (chưa có điểm → trộn các kỹ năng), bậc 1.
            var latest = (await db.Snapshots.AsNoTracking().Where(s => s.StudentId == actor.Id).ToListAsync(ct))
                .Where(s => string.CompareOrdinal(s.WeekStart, week) <= 0)
                .OrderByDescending(s => s.WeekStart, StringComparer.Ordinal).FirstOrDefault();
            focus = latest is null ? null : ProposalRules.Weakest(latest.Scores)?.Skill;
            level = 1;
        }

        var lastAnswered = (await db.Attempts.AsNoTracking().Where(a => a.StudentId == actor.Id)
                .Select(a => new { a.QuestionId, a.SubmittedAtUtc }).ToListAsync(ct))
            .GroupBy(a => a.QuestionId)
            .ToDictionary(g => g.Key, g => g.Max(a => a.SubmittedAtUtc));

        // Câu của bài đánh giá đầu vào mà em chưa làm thì để dành cho bài đầu vào; câu đã làm thì coi như câu đã làm.
        var placementId = config["Assessment:PlacementId"] ?? "placement-nha-tran-v1";
        var placement = (await db.Assessments.AsNoTracking().FirstOrDefaultAsync(a => a.Id == placementId, ct))?.QuestionIds ?? [];

        // Bộ câu theo giáo viên: câu chung + câu riêng của các giáo viên đang phụ trách lớp của em. Bỏ câu BGH ẩn toàn trường
        // và câu bất kỳ giáo viên nào của em đã ẩn. StudentIds lưu JSON nên lọc lớp trong bộ nhớ (số lớp nhỏ).
        var teacherIds = (await db.Classes.AsNoTracking().ToListAsync(ct))
            .Where(c => c.StudentIds.Contains(actor.Id)).Select(c => c.TeacherId).Distinct().ToList();
        var teacherHides = (await db.QuestionHides.AsNoTracking().Where(h => teacherIds.Contains(h.TeacherId))
            .Select(h => h.QuestionId).ToListAsync(ct)).ToHashSet(StringComparer.Ordinal);
        var candidates = (await db.Questions.AsNoTracking()
                .Where(q => !q.Hidden && (q.OwnerTeacherId == null || teacherIds.Contains(q.OwnerTeacherId)))
                .Select(q => q.Data).ToListAsync(ct))
            .Where(q => !teacherHides.Contains(q.Id))
            .Where(q => !placement.Contains(q.Id) || lastAnswered.ContainsKey(q.Id));

        var pool = PracticeSelection.BuildPool(candidates, lastAnswered, focus, level, $"{actor.Id}|{week}");
        // Giống bài đầu vào: không gửi ý chính / bài mẫu / ghi chú người chấm (server chấm); đáp án MCQ/ORDER vẫn gửi để chấm offline.
        var forStudent = pool.Select(q => q with { KeyPoints = null, SampleAnswer = null, GraderNote = null }).ToList();
        return new PracticeSessionDto(week, assigned, completed, plan, focus, level, forStudent);
    }
}
