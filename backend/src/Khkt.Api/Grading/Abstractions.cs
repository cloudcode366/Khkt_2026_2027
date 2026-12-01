using Khkt.Api.Domain;

namespace Khkt.Api.Grading;

/// <summary>
/// Dữ liệu gửi cho bộ chấm. KHÔNG có tên, username hay id học sinh (an toàn trẻ em) —
/// chỉ có đề bài, tiêu chí và câu trả lời.
/// </summary>
public sealed record GradingRequest(
    QuestionType Type,
    SkillCode Skill,
    string Prompt,
    string? Passage,
    IReadOnlyList<string> KeyPoints,
    string? SampleAnswer,
    string? GraderNote,
    string AnswerText);

/// <summary>
/// Kết quả thô của bộ chấm. Server tự tính điểm nội dung từ mức từng ý chính và tự tính tổng
/// (<see cref="GradingRules"/>), không tin điểm tổng do AI đưa ra.
/// </summary>
public sealed record GraderOutput(
    IReadOnlyList<KeyPointLevel> KeyPoints,
    double Focus,
    double Expression,
    IReadOnlyList<ErrorCode> ErrorCodes,
    GradingNotes Notes)
{
    /// <summary>Số token vào/ra của lần gọi AI (null với bộ chấm Fake). Chỉ dùng để đo chi phí (công cụ K6), server không lưu.</summary>
    public GraderUsage? Usage { get; init; }
}

public sealed record GraderUsage(long InputTokens, long OutputTokens);

public interface IAnswerGrader
{
    /// <summary>Tên bộ chấm, đưa vào hash cache để kết quả của bộ chấm này không dùng lẫn cho bộ chấm khác.</summary>
    string Name { get; }
    Task<GraderOutput> GradeAsync(GradingRequest request, CancellationToken ct);
}

/// <summary>Kết quả chuyển giọng nói thành chữ. Confidence 0–1 (null = dịch vụ không cho biết).</summary>
public sealed record TranscriptionResult(string Text, double? Confidence);

public interface ITranscriber
{
    string Name { get; }
    Task<TranscriptionResult> TranscribeAsync(Stream audio, string fileName, CancellationToken ct);
}

/// <summary>Phát sự kiện chấm xong (SignalR). Tách interface để test.</summary>
public interface IGradingNotifier
{
    Task GradingUpdatedAsync(string studentId, GradingUpdateDto update, CancellationToken ct);
    Task AttemptGradedAsync(IEnumerable<string> classIds, AttemptGradedEvent evt, CancellationToken ct);
}

/// <summary>
/// Giống kiểu GradingUpdate của mobile: Pick&lt;Attempt, 'id'|'rubric'|'result'|'gradingStatus'&gt;.
/// KHÔNG có errorCodes: mã lỗi chỉ giáo viên được thấy, mọi payload gửi học sinh đều không chứa.
/// </summary>
public sealed record GradingUpdateDto(string Id, RubricScore? Rubric, AttemptResult? Result, GradingStatus GradingStatus);

/// <summary>Báo cho web giáo viên: có bài mới vào mục "Cần xem lại" (hoặc vừa được sửa).</summary>
public sealed record AttemptGradedEvent(string AttemptId, string StudentId, string QuestionId, GradingStatus GradingStatus);

public sealed class GradingOptions
{
    /// <summary>Số lần thử chấm khi gặp lỗi (mạng, API) trước khi chuyển NEEDS_REVIEW.</summary>
    public int MaxTries { get; set; } = 3;
    /// <summary>Thời gian chờ trước khi thử lại.</summary>
    public int RetryDelayMs { get; set; } = 5000;
    /// <summary>Bản chuyển giọng nói ít hơn số từ này thì không chấm (K8).</summary>
    public int MinTranscriptWords { get; set; } = 3;
    /// <summary>Độ tin cậy nhận dạng thấp hơn ngưỡng này thì không chấm (K8).</summary>
    public double MinTranscriptConfidence { get; set; } = 0.6;
    /// <summary>Nhà cung cấp chuyển giọng nói: "groq" | "openai". Trống = Groq nếu có GROQ_API_KEY, không thì OpenAI.</summary>
    public string? Transcriber { get; set; }
    /// <summary>Model Groq Whisper (mặc định whisper-large-v3-turbo; whisper-large-v3 chính xác hơn, đắt hơn).</summary>
    public string? TranscribeModel { get; set; }
    /// <summary>Độ trễ giả lập của bộ chấm Fake (ms), để demo thấy trạng thái "đang chấm".</summary>
    public int FakeDelayMs { get; set; } = 1500;
    /// <summary>
    /// Bài SPEAK đã nhận nhưng chờ file ghi âm quá lâu (tính từ lúc server nhận bài) → NEEDS_REVIEW để giáo viên biết,
    /// không để kẹt PENDING mãi. Cấu hình dạng "01:00:00".
    /// </summary>
    public TimeSpan AudioWaitTimeout { get; set; } = TimeSpan.FromHours(1);
    /// <summary>Chu kỳ quét các bài SPEAK chờ file ghi âm.</summary>
    public TimeSpan AudioWaitCheckInterval { get; set; } = TimeSpan.FromMinutes(5);
}
