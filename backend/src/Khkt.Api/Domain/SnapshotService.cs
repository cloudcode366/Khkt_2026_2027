using Khkt.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Khkt.Api.Domain;

/// <summary>
/// Hồ sơ năng lực theo tuần.
/// - Học sinh CHƯA có điểm tuần nào: khi làm bài đánh giá đầu vào, server tạo điểm tuần hiện tại từ các bài đã có kết quả
///   (nguồn PLACEMENT) và tính lại mỗi khi có thêm bài được chấm / giáo viên sửa điểm trong tuần đó.
/// - Điểm tuần đã chốt (SEED, các tuần trước) không bị ghi đè, để màu không nhảy sau từng bài (quy tắc mục 3).
/// Điểm tuần chốt mỗi sáng thứ Hai (WEEKLY) và nút "Đánh giá lại" (MANUAL): xem Endpoints/WeeklyService.cs.
/// </summary>
public sealed class SnapshotService(AppDbContext db, ISkillScorer scorer, WeekClock clock)
{
    public async Task RefreshPlacementSnapshotAsync(string studentId, CancellationToken ct)
    {
        var week = clock.CurrentWeek;
        var snapshots = await db.Snapshots.Where(s => s.StudentId == studentId).ToListAsync(ct);
        var current = snapshots.FirstOrDefault(s => s.WeekStart == week);
        var canWrite = snapshots.Count == 0 || (snapshots.Count == 1 && current?.Source == SnapshotSource.Placement);
        if (!canWrite) return;

        var attempts = await db.Attempts.AsNoTracking().Where(a => a.StudentId == studentId && a.Result != null).ToListAsync(ct);
        if (attempts.Count == 0) return;
        var qIds = attempts.Select(a => a.QuestionId).Distinct().ToList();
        var questions = await db.Questions.AsNoTracking().Where(q => qIds.Contains(q.Id)).ToDictionaryAsync(q => q.Id, q => q.Data, ct);
        var scores = scorer.Score(attempts.Select(a => a.ToDto(false)), questions);
        var average = StatusRules.AverageScore(scores);

        if (current is null)
        {
            db.Snapshots.Add(new WeeklySnapshotEntity
            {
                StudentId = studentId, WeekStart = week, Scores = scores, Average = average, Source = SnapshotSource.Placement,
            });
        }
        else
        {
            current.Scores = scores;
            current.Average = average;
        }
        await db.SaveChangesAsync(ct);
    }
}
