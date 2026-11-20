using System.Diagnostics.CodeAnalysis;
using System.Globalization;
using Khkt.Api.Audio;
using Khkt.Api.Data;
using Khkt.Api.Domain;
using Khkt.Api.Grading;
using Microsoft.EntityFrameworkCore;

namespace Khkt.Api.Endpoints;

public enum IngestStatus { ACCEPTED, DUPLICATE, REJECTED }

/// <summary>Kết quả nhận từng bài. gradingStatus là trạng thái server đang giữ (LOCAL / PENDING / ...).</summary>
public sealed record IngestResult(string Id, IngestStatus Status, GradingStatus? GradingStatus = null, string? Error = null);

public sealed class AttemptService(
    AppDbContext db,
    GradingQueue queue,
    SnapshotService snapshots,
    AudioStorage audio,
    IGradingNotifier notifier,
    WeekClock clock)
{
    public const int MaxBatch = 200;

    /// <summary>
    /// Nhận bài theo lô, idempotent theo attempt.id: gửi lại cùng id không tạo bản mới và không đổi dữ liệu đã có.
    /// Server chấm lại MCQ/ORDER bằng cùng quy tắc với app (không tin điểm client gửi).
    /// WRITE có chữ → PENDING và vào hàng đợi chấm; SPEAK có ghi âm → PENDING, chờ upload file rồi mới chấm.
    /// </summary>
    public async Task<List<IngestResult>> IngestAsync(UserEntity student, IReadOnlyList<AttemptDto> attempts, CancellationToken ct)
    {
        AccessService.RequireRole(student, Role.STUDENT);
        if (attempts.Count > MaxBatch) throw ApiException.BadRequest($"Mỗi lần gửi tối đa {MaxBatch} bài.");

        var ids = attempts.Select(a => a.Id).Distinct().ToList();
        var existing = await db.Attempts.AsNoTracking().Where(a => ids.Contains(a.Id))
            .Select(a => new { a.Id, a.StudentId, a.GradingStatus }).ToDictionaryAsync(a => a.Id, ct);
        var qIds = attempts.Select(a => a.QuestionId).Distinct().ToList();
        var questions = await db.Questions.AsNoTracking().Where(q => qIds.Contains(q.Id)).ToDictionaryAsync(q => q.Id, q => q.Data, ct);

        var results = new List<IngestResult>();
        var toGrade = new List<string>();
        var seen = new HashSet<string>();
        foreach (var a in attempts)
        {
            if (!IsValidAttemptId(a.Id))
            {
                results.Add(new IngestResult(a.Id ?? "", IngestStatus.REJECTED, Error: "Mã bài làm không hợp lệ."));
                continue;
            }
            if (existing.TryGetValue(a.Id, out var old) || !seen.Add(a.Id))
            {
                if (old is not null && old.StudentId != student.Id)
                    results.Add(new IngestResult(a.Id, IngestStatus.REJECTED, Error: "Mã bài làm đã được dùng."));
                else
                    results.Add(new IngestResult(a.Id, IngestStatus.DUPLICATE, old?.GradingStatus));
                continue;
            }
            if (a.StudentId != student.Id)
            {
                results.Add(new IngestResult(a.Id, IngestStatus.REJECTED, Error: "Bài làm không thuộc tài khoản đang đăng nhập."));
                continue;
            }
            if (!questions.TryGetValue(a.QuestionId, out var q))
            {
                results.Add(new IngestResult(a.Id, IngestStatus.REJECTED, Error: "Không tìm thấy câu hỏi."));
                continue;
            }
            if (!DateTimeOffset.TryParse(a.SubmittedAt, CultureInfo.InvariantCulture, DateTimeStyles.None, out var submitted)
                || !DateTimeOffset.TryParse(a.StartedAt, CultureInfo.InvariantCulture, DateTimeStyles.None, out _))
            {
                results.Add(new IngestResult(a.Id, IngestStatus.REJECTED, Error: "Thời gian làm bài không hợp lệ."));
                continue;
            }

            var entity = Build(a, q, submitted);
            db.Attempts.Add(entity);
            results.Add(new IngestResult(a.Id, IngestStatus.ACCEPTED, entity.GradingStatus));
            if (entity.GradingStatus == GradingStatus.PENDING && q.Type == QuestionType.WRITE) toGrade.Add(entity.Id);
        }

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            // Hai request gửi cùng id song song: bản kia đã ghi trước → coi cả lô là đã nhận, client gửi lại sẽ ra DUPLICATE.
            throw ApiException.Conflict("Bài làm đang được gửi từ nơi khác, vui lòng thử lại.");
        }

        foreach (var id in toGrade) await queue.EnqueueAsync(id, ct);
        if (results.Any(r => r.Status == IngestStatus.ACCEPTED)) await snapshots.RefreshPlacementSnapshotAsync(student.Id, ct);
        return results;
    }

    /// <summary>
    /// Mã bài do app sinh (att-xxx / uuid): chỉ chữ, số, '-', '_' và tối đa 100 ký tự. Chặn mã lạ vì mã được dùng làm
    /// tên file ghi âm — hai mã khác nhau chỉ ở ký tự đặc biệt sẽ trùng tên file sau khi lọc.
    /// </summary>
    public static bool IsValidAttemptId([NotNullWhen(true)] string? id) =>
        !string.IsNullOrEmpty(id) && id.Length <= 100 && id.All(c => char.IsAsciiLetterOrDigit(c) || c is '-' or '_');

    /// <summary>Độ dài tối đa của câu trả lời viết. Dài hơn thì cắt bớt khi lưu (không từ chối — tránh mất bài làm offline).</summary>
    public const int MaxAnswerTextLength = 5000;

    private static AttemptAnswer LimitText(AttemptAnswer answer)
    {
        if (answer.Text is not { Length: > MaxAnswerTextLength } text) return answer;
        var cut = MaxAnswerTextLength;
        if (char.IsHighSurrogate(text[cut - 1])) cut--; // không cắt đôi ký tự (emoji...)
        return answer with { Text = text[..cut] };
    }

    private AttemptEntity Build(AttemptDto a, QuestionDto q, DateTimeOffset submitted)
    {
        var e = new AttemptEntity
        {
            Id = a.Id, StudentId = a.StudentId, QuestionId = a.QuestionId,
            Answer = LimitText(a.Answer), StartedAt = a.StartedAt, SubmittedAt = a.SubmittedAt,
            SubmittedAtUtc = submitted.ToUniversalTime(), DurationMs = Math.Max(0, a.DurationMs), ReceivedAt = clock.Now,
        };
        switch (q.Type)
        {
            case QuestionType.MCQ or QuestionType.ORDER:
                var g = ObjectiveGrading.GradeObjective(q, a.Answer, e.DurationMs);
                e.Correct = g.Correct;
                e.Result = g.Result;
                e.ErrorCodes = g.ErrorCodes;
                e.GradingStatus = GradingStatus.LOCAL;
                break;
            default:
                if (ObjectiveGrading.IsBlank(q, a.Answer))
                {
                    e.Rubric = Rubric.Build(0, 0, 0);
                    e.Result = AttemptResult.FAIL;
                    e.ErrorCodes = [ErrorCode.D1];
                    e.GradingStatus = GradingStatus.LOCAL;
                }
                else
                {
                    // audioUri của app là đường dẫn trên máy → bỏ, sẽ thay bằng URL server khi upload file.
                    if (q.Type == QuestionType.SPEAK) e.Answer = a.Answer with { AudioUri = null, Text = null };
                    e.GradingStatus = GradingStatus.PENDING;
                }
                break;
        }
        return e;
    }

    /// <summary>
    /// Nhận file ghi âm (bản học sinh đã chọn) cho một bài SPEAK đã gửi, rồi đưa vào hàng đợi chấm.
    /// File tới muộn sau khi bài đã bị chuyển NEEDS_REVIEW vì quá hạn chờ (<see cref="AudioWaitService"/>) và giáo viên
    /// chưa sửa điểm → vẫn nhận và chấm lại bình thường. Trả về kết quả gọn, không có mã lỗi (payload học sinh).
    /// </summary>
    public async Task<AudioUploadResult> SaveAudioAsync(UserEntity student, string attemptId, IFormFile file, CancellationToken ct)
    {
        AccessService.RequireRole(student, Role.STUDENT);
        var attempt = await db.Attempts.FirstOrDefaultAsync(a => a.Id == attemptId, ct) ?? throw ApiException.NotFound("Không tìm thấy bài làm.");
        if (attempt.StudentId != student.Id) throw ApiException.Forbidden();
        var q = (await db.Questions.AsNoTracking().FirstAsync(x => x.Id == attempt.QuestionId, ct)).Data;
        if (q.Type != QuestionType.SPEAK) throw ApiException.BadRequest("Chỉ câu trả lời bằng lời nói mới có ghi âm.");
        var lateAfterTimeout = AudioWaitService.IsWaitingTimedOut(attempt);
        if (attempt.AudioPath is not null || (attempt.GradingStatus != GradingStatus.PENDING && !lateAfterTimeout))
            return new AudioUploadResult(attempt.Id, attempt.GradingStatus); // gửi lại / giáo viên đã chấm: bỏ qua

        if (file.Length == 0) throw ApiException.BadRequest("File ghi âm trống.");
        if (file.Length > AudioStorage.MaxBytes) throw ApiException.BadRequest("File ghi âm quá lớn (tối đa 15 MB).");
        var ext = Path.GetExtension(file.FileName);
        if (string.IsNullOrEmpty(ext) || !AudioStorage.ContentTypes.ContainsKey(ext)) throw ApiException.BadRequest("Định dạng ghi âm không hỗ trợ.");
        // Kiểm nội dung thật (magic bytes), không chỉ tin đuôi file. Đuôi lệch nhóm nhưng nội dung hợp lệ → lưu theo nội dung.
        var header = new byte[AudioSignature.HeaderLength];
        int read;
        await using (var probe = file.OpenReadStream())
            read = await probe.ReadAtLeastAsync(header, header.Length, throwOnEndOfStream: false, ct);
        ext = AudioSignature.ResolveExtension(ext, header.AsSpan(0, read))
            ?? throw ApiException.BadRequest("File gửi lên không phải ghi âm hợp lệ.");

        await using (var stream = file.OpenReadStream())
            attempt.AudioPath = await audio.SaveAsync(attempt.Id, ext, stream, clock.Now, ct);
        attempt.AudioSavedAt = clock.Now;
        attempt.Answer = attempt.Answer with { AudioUri = $"/api/attempts/{Uri.EscapeDataString(attempt.Id)}/audio" };
        if (lateAfterTimeout)
        {
            attempt.GradingStatus = GradingStatus.PENDING;
            attempt.GradingNotes = null;
            attempt.GradingTries = 0;
        }
        await db.SaveChangesAsync(ct);
        await queue.EnqueueAsync(attempt.Id, ct);
        return new AudioUploadResult(attempt.Id, attempt.GradingStatus);
    }

    public async Task<List<GradingUpdateDto>> GetGradingUpdatesAsync(UserEntity student, IReadOnlyCollection<string> ids, CancellationToken ct)
    {
        AccessService.RequireRole(student, Role.STUDENT);
        if (ids.Count > MaxBatch) throw ApiException.BadRequest($"Tối đa {MaxBatch} mã bài mỗi lần.");
        var list = await db.Attempts.AsNoTracking()
            .Where(a => ids.Contains(a.Id) && a.StudentId == student.Id && a.GradingStatus != GradingStatus.PENDING)
            .ToListAsync(ct);
        return list.Select(a => new GradingUpdateDto(a.Id, a.Rubric, a.Result, a.GradingStatus)).ToList();
    }

    /// <summary>Giáo viên sửa điểm từng tiêu chí và loại lỗi → TEACHER_EDITED, tính lại hồ sơ, báo học sinh.</summary>
    public async Task<AttemptDto> SaveReviewAsync(UserEntity teacher, string attemptId, ReviewRequest body, AccessService access, CancellationToken ct)
    {
        AccessService.RequireRole(teacher, Role.TEACHER);
        var a = await db.Attempts.FirstOrDefaultAsync(x => x.Id == attemptId, ct) ?? throw ApiException.NotFound("Không tìm thấy bài làm.");
        await access.RequireTeacherOfStudent(teacher, a.StudentId, ct);
        var q = (await db.Questions.AsNoTracking().FirstAsync(x => x.Id == a.QuestionId, ct)).Data;
        if (q.Type is not (QuestionType.WRITE or QuestionType.SPEAK)) throw ApiException.BadRequest("Chỉ chấm lại câu viết hoặc câu nói.");
        if (body.Rubric is null) throw ApiException.BadRequest("Thiếu điểm.");

        RubricScore checkedRubric;
        try { checkedRubric = Rubric.Build(body.Rubric.Content, body.Rubric.Focus, body.Rubric.Expression); }
        catch (RubricValidationException ex) { throw ApiException.BadRequest(ex.Message); }

        a.Rubric = checkedRubric;
        a.Result = Rubric.ResultFromTotal(checkedRubric.Total);
        a.ErrorCodes = (body.ErrorCodes ?? []).Distinct().ToList();
        a.GradingStatus = GradingStatus.TEACHER_EDITED;
        a.ReviewedBy = teacher.Id;
        a.ReviewedAt = clock.Now;
        await db.SaveChangesAsync(ct);

        // Bộ đếm "3 lần cùng lỗi" và hồ sơ trong tuần tính trực tiếp từ bài làm nên tự đúng sau khi sửa (WeeklyService).
        await snapshots.RefreshPlacementSnapshotAsync(a.StudentId, ct);
        await GradingProcessor.NotifyAsync(db, notifier, a, ct);
        return a.ToDto(true);
    }
}

/// <summary>Kết quả upload ghi âm trả cho học sinh (không có mã lỗi).</summary>
public sealed record AudioUploadResult(string Id, GradingStatus GradingStatus);

public sealed record ReviewRubric(double Content, double Focus, double Expression, double? Total);
public sealed record ReviewRequest(ReviewRubric? Rubric, List<ErrorCode>? ErrorCodes);
