using Khkt.Api.Data;
using Khkt.Api.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Khkt.Api.Grading;

/// <summary>
/// Job định kỳ: bài SPEAK đã nhận nhưng file ghi âm không tới sau <see cref="GradingOptions.AudioWaitTimeout"/>
/// (tính từ lúc server nhận bài) → chuyển NEEDS_REVIEW kèm ghi chú cho giáo viên, phát SignalR như pipeline chấm.
/// Nếu sau đó file vẫn tới (và giáo viên chưa sửa điểm) thì <c>AttemptService.SaveAudioAsync</c> nhận và chấm lại.
/// </summary>
public sealed class AudioWaitService(IServiceScopeFactory scopes, IOptions<GradingOptions> options, TimeProvider time, ILogger<AudioWaitService> log)
    : BackgroundService
{
    /// <summary>Ghi chú cho giáo viên; đồng thời là dấu hiệu "NEEDS_REVIEW vì thiếu file" để nhận file tới muộn.</summary>
    public const string MissingAudioNote = "Không nhận được file ghi âm từ máy của học sinh. Cần giáo viên xem lại.";

    /// <summary>Bài đang NEEDS_REVIEW chỉ vì hết hạn chờ file ghi âm (chưa có file, giáo viên chưa sửa).</summary>
    public static bool IsWaitingTimedOut(AttemptEntity a) =>
        a.GradingStatus == GradingStatus.NEEDS_REVIEW && a.AudioPath is null && a.GradingNotes?.Summary == MissingAudioNote;

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var interval = options.Value.AudioWaitCheckInterval;
        if (interval <= TimeSpan.Zero) interval = TimeSpan.FromMinutes(5);
        using var timer = new PeriodicTimer(interval, time);
        do
        {
            try
            {
                using var scope = scopes.CreateScope();
                var sp = scope.ServiceProvider;
                var n = await ExpireAsync(sp.GetRequiredService<AppDbContext>(), sp.GetRequiredService<IGradingNotifier>(),
                    time.GetUtcNow(), options.Value.AudioWaitTimeout, stoppingToken);
                if (n > 0) log.LogInformation("{Count} bài nói không nhận được file ghi âm, chuyển giáo viên xem lại.", n);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                log.LogError(ex, "Quét bài nói chờ file ghi âm thất bại.");
            }
        } while (await timer.WaitForNextTickAsync(stoppingToken));
    }

    /// <summary>Chuyển các bài SPEAK PENDING, chưa có file, nhận trước <c>now - timeout</c> sang NEEDS_REVIEW. Trả số bài đã chuyển.</summary>
    public static async Task<int> ExpireAsync(AppDbContext db, IGradingNotifier notifier, DateTimeOffset now, TimeSpan timeout, CancellationToken ct)
    {
        var cutoff = now - timeout;
        var candidates = await db.Attempts
            .Where(a => a.GradingStatus == GradingStatus.PENDING && a.AudioPath == null && a.ReceivedAt < cutoff)
            .ToListAsync(ct);
        if (candidates.Count == 0) return 0;

        var qIds = candidates.Select(a => a.QuestionId).Distinct().ToList();
        var speak = (await db.Questions.AsNoTracking().Where(q => qIds.Contains(q.Id)).ToListAsync(ct))
            .Where(q => q.Data.Type == QuestionType.SPEAK).Select(q => q.Id).ToHashSet();
        var expired = candidates.Where(a => speak.Contains(a.QuestionId)).ToList();
        foreach (var a in expired)
        {
            a.GradingStatus = GradingStatus.NEEDS_REVIEW;
            a.GradingNotes = new GradingNotes(null, null, null, MissingAudioNote);
        }
        await db.SaveChangesAsync(ct);

        foreach (var a in expired) await GradingProcessor.NotifyAsync(db, notifier, a, ct);
        return expired.Count;
    }
}
