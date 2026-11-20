using System.Threading.Channels;
using Khkt.Api.Audio;
using Khkt.Api.Data;
using Khkt.Api.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Khkt.Api.Grading;

/// <summary>Hàng đợi chấm trong process (K16). Chỉ chứa id bài làm; dữ liệu đọc lại từ DB khi chấm.</summary>
public sealed class GradingQueue
{
    private readonly Channel<string> channel = Channel.CreateUnbounded<string>(new UnboundedChannelOptions { SingleReader = true });

    public ValueTask EnqueueAsync(string attemptId, CancellationToken ct = default) => channel.Writer.WriteAsync(attemptId, ct);

    public IAsyncEnumerable<string> ReadAllAsync(CancellationToken ct) => channel.Reader.ReadAllAsync(ct);
}

/// <summary>Chạy nền: lấy bài từ hàng đợi và chấm lần lượt. Khởi động lại thì nạp lại các bài PENDING còn dở.</summary>
public sealed class GradingWorker(GradingQueue queue, IServiceScopeFactory scopes, ILogger<GradingWorker> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await RequeuePendingAsync(stoppingToken);
        await foreach (var id in queue.ReadAllAsync(stoppingToken))
        {
            try
            {
                using var scope = scopes.CreateScope();
                await scope.ServiceProvider.GetRequiredService<GradingProcessor>().ProcessAsync(id, stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                log.LogError(ex, "Lỗi không mong đợi khi chấm bài {AttemptId}", id);
            }
        }
    }

    private async Task RequeuePendingAsync(CancellationToken ct)
    {
        try
        {
            using var scope = scopes.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var pending = await db.Attempts.AsNoTracking()
                .Where(a => a.GradingStatus == GradingStatus.PENDING)
                .Select(a => new { a.Id, a.QuestionId, a.AudioPath })
                .ToListAsync(ct);
            var speakIds = await db.Questions.AsNoTracking().ToListAsync(ct);
            var speak = speakIds.Where(q => q.Data.Type == QuestionType.SPEAK).Select(q => q.Id).ToHashSet();
            foreach (var a in pending.Where(a => !speak.Contains(a.QuestionId) || a.AudioPath is not null))
                await queue.EnqueueAsync(a.Id, ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            log.LogWarning(ex, "Không nạp lại được các bài đang chờ chấm.");
        }
    }
}

/// <summary>Chấm một bài WRITE/SPEAK: (chuyển giọng nói →) cache → bộ chấm → kiểm thang → lưu → phát SignalR.</summary>
public sealed class GradingProcessor(
    AppDbContext db,
    IAnswerGrader grader,
    ITranscriber transcriber,
    AudioStorage audio,
    SnapshotService snapshots,
    IGradingNotifier notifier,
    GradingQueue queue,
    WeekClock clock,
    IOptions<GradingOptions> options,
    ILogger<GradingProcessor> log)
{
    private GradingOptions Opt => options.Value;

    public async Task ProcessAsync(string attemptId, CancellationToken ct)
    {
        var attempt = await db.Attempts.FirstOrDefaultAsync(a => a.Id == attemptId, ct);
        if (attempt is null || attempt.GradingStatus != GradingStatus.PENDING) return;
        var question = (await db.Questions.AsNoTracking().FirstOrDefaultAsync(q => q.Id == attempt.QuestionId, ct))?.Data;
        if (question is null || question.Type is not (QuestionType.WRITE or QuestionType.SPEAK)) return;

        GradingOutcome outcome;
        try
        {
            outcome = await GradeAsync(attempt, question, ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException || !ct.IsCancellationRequested)
        {
            attempt.GradingTries++;
            if (attempt.GradingTries < Opt.MaxTries)
            {
                log.LogWarning(ex, "Chấm bài {AttemptId} lỗi (lần {Try}), sẽ thử lại.", attemptId, attempt.GradingTries);
                await db.SaveChangesAsync(ct);
                _ = RetryLaterAsync(attemptId);
                return;
            }
            log.LogError(ex, "Chấm bài {AttemptId} lỗi {Try} lần, chuyển giáo viên chấm.", attemptId, attempt.GradingTries);
            outcome = new GradingOutcome(null, null, [], GradingStatus.NEEDS_REVIEW,
                new GradingNotes(null, null, null, "Hệ thống chấm tự động đang gặp sự cố. Cần giáo viên chấm."));
        }

        // Trong lúc chờ AI (vài giây), giáo viên có thể đã sửa điểm bài này (vd. bài nói tới muộn được chấm lại
        // khi giáo viên đang mở màn sửa điểm) → không ghi đè điểm giáo viên.
        var current = await db.Attempts.AsNoTracking().Where(a => a.Id == attemptId).Select(a => a.GradingStatus).FirstOrDefaultAsync(ct);
        if (current != GradingStatus.PENDING)
        {
            log.LogInformation("Bài {AttemptId} đã được giáo viên xử lý trong lúc chấm, bỏ kết quả AI.", attemptId);
            return;
        }

        attempt.Rubric = outcome.Rubric;
        attempt.Result = outcome.Result;
        attempt.ErrorCodes = outcome.ErrorCodes;
        attempt.GradingStatus = outcome.Status;
        attempt.GradingNotes = outcome.Notes;
        await db.SaveChangesAsync(ct);

        await snapshots.RefreshPlacementSnapshotAsync(attempt.StudentId, ct);
        await NotifyAsync(db, notifier, attempt, ct);
    }

    /// <summary>Phát "gradingUpdated" cho học sinh và "attemptGraded" cho giáo viên các lớp của em.</summary>
    public static async Task NotifyAsync(AppDbContext db, IGradingNotifier notifier, AttemptEntity attempt, CancellationToken ct)
    {
        var update = new GradingUpdateDto(attempt.Id, attempt.Rubric, attempt.Result, attempt.GradingStatus);
        await notifier.GradingUpdatedAsync(attempt.StudentId, update, ct);
        var student = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == attempt.StudentId, ct);
        await notifier.AttemptGradedAsync(student?.ClassIds ?? [],
            new AttemptGradedEvent(attempt.Id, attempt.StudentId, attempt.QuestionId, attempt.GradingStatus), ct);
    }

    private async Task RetryLaterAsync(string attemptId)
    {
        await Task.Delay(Opt.RetryDelayMs);
        await queue.EnqueueAsync(attemptId);
    }

    private async Task<GradingOutcome> GradeAsync(AttemptEntity attempt, QuestionDto q, CancellationToken ct)
    {
        string answerText;
        if (q.Type == QuestionType.SPEAK)
        {
            if (attempt.Transcript is null)
            {
                if (attempt.AudioPath is null) throw new InvalidOperationException("Bài nói chưa có file ghi âm.");
                await using var stream = audio.OpenRead(attempt.AudioPath);
                var tr = await transcriber.TranscribeAsync(stream, Path.GetFileName(attempt.AudioPath), ct);
                attempt.Transcript = tr.Text.Trim();
                attempt.Answer = attempt.Answer with { Text = attempt.Transcript };
                // K8: máy nghe không rõ thì KHÔNG chấm, để giáo viên nghe lại — tránh trừ điểm em vì lỗi của máy.
                var tooShort = ObjectiveGrading.WordCount(attempt.Transcript) < Opt.MinTranscriptWords;
                var unsure = tr.Confidence is { } c && c < Opt.MinTranscriptConfidence;
                if (tooShort || unsure)
                {
                    return new GradingOutcome(null, null, [], GradingStatus.NEEDS_REVIEW,
                        new GradingNotes(null, null, null, "Máy nghe chưa rõ câu trả lời. Cần giáo viên nghe lại bản ghi âm."));
                }
            }
            answerText = attempt.Transcript;
        }
        else
        {
            answerText = attempt.Answer.Text ?? "";
        }

        var key = GradingRules.CacheKey(grader.Name, q, answerText);
        var cached = await db.GradingCache.AsNoTracking().FirstOrDefaultAsync(c => c.Hash == key, ct);
        if (cached is not null)
        {
            return new GradingOutcome(cached.Rubric, cached.Rubric is null ? null : Rubric.ResultFromTotal(cached.Rubric.Total),
                [.. cached.ErrorCodes], cached.Status, cached.Notes ?? new GradingNotes(null, null, null, null));
        }

        var request = new GradingRequest(q.Type, q.Skill, q.Prompt, q.Passage, q.KeyPoints ?? [], q.SampleAnswer, q.GraderNote, answerText);
        var raw = await grader.GradeAsync(request, ct);
        var outcome = GradingRules.Evaluate(raw, request.KeyPoints.Count);

        // Chỉ lưu cache kết quả hợp lệ; kết quả sai thang thì lần sau cho AI chấm lại.
        if (outcome.Status == GradingStatus.GRADED)
        {
            db.GradingCache.Add(new GradingCacheEntity
            {
                Hash = key, Rubric = outcome.Rubric, ErrorCodes = outcome.ErrorCodes, Notes = outcome.Notes,
                Status = outcome.Status, GraderName = grader.Name, CreatedAt = clock.Now,
            });
        }
        return outcome;
    }
}
