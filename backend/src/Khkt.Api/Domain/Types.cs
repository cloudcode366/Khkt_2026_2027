// Hợp đồng dữ liệu chung — chép đúng từ .trellis/tasks/11-17-demo-mvp/design.md mục 2.
// Tên enum giữ NGUYÊN chữ hoa như kiểu TS để JSON ra đúng giá trị ('NO_DATA', 'A1', ...).
// Thuộc tính serialize camelCase (cấu hình ở JsonDefaults), null thì bỏ qua (giống trường optional của TS).
#pragma warning disable CA1707 // tên enum có dấu gạch dưới để khớp TS
using System.Text.Json.Serialization;

namespace Khkt.Api.Domain;

public enum Role { STUDENT, TEACHER, PRINCIPAL }

/// <summary>6 kỹ năng đã chốt.</summary>
public enum SkillCode { NB, YC, NN, SX, DD, LN }

/// <summary>14 loại lỗi + Khác (docs/de-xuat-loai-loi.md). Chỉ giáo viên thấy.</summary>
public enum ErrorCode { A1, A2, A3, A4, B1, B2, B3, B4, C1, C2, C3, C4, D1, D2, OTHER }

public enum StatusColor { NO_DATA, RED, YELLOW, GREEN }

/// <summary>Xu hướng. Trong DTO dùng <c>Trend?</c>: null = tuần đầu.</summary>
public enum Trend { UP, FLAT, DOWN }

public enum QuestionType { MCQ, ORDER, WRITE, SPEAK }

public enum GradingStatus { LOCAL, PENDING, GRADED, NEEDS_REVIEW, TEACHER_EDITED }

public enum AttemptResult { PASS, PARTIAL, FAIL }

public enum ProposalKind { WEEKLY_PLAN, SUPPORT_LEVEL, AI_COMMENT, GROUP_REVIEW, MEET_STUDENT }

public enum ProposalDecision { PENDING, ACCEPTED, EDITED, REJECTED }

/// <summary>Cách hỗ trợ theo thang đã chốt: chữ → hình ảnh → từ khoá → câu mẫu → nói (docs/de-xuat-loai-loi.md).</summary>
public enum SupportMode { TEXT, IMAGE, KEYWORD, SAMPLE, SPEECH }

public static class Skills
{
    public static readonly SkillCode[] All = [SkillCode.NB, SkillCode.YC, SkillCode.NN, SkillCode.SX, SkillCode.DD, SkillCode.LN];

    public static readonly IReadOnlyDictionary<SkillCode, string> Labels = new Dictionary<SkillCode, string>
    {
        [SkillCode.NB] = "Nhận biết thông tin",
        [SkillCode.YC] = "Xác định ý chính",
        [SkillCode.NN] = "Hiểu nguyên nhân",
        [SkillCode.SX] = "Sắp xếp sự kiện",
        [SkillCode.DD] = "Diễn đạt",
        [SkillCode.LN] = "Trả lời bằng lời nói",
    };
}

public sealed record OptionDto(string Id, string Text, ErrorCode? ErrorCode = null);

public sealed record QuestionDto
{
    public required string Id { get; init; }
    public required QuestionType Type { get; init; }
    public required SkillCode Skill { get; init; }
    public required int Level { get; init; }
    /// <summary>Chủ đề (tuỳ chọn), ví dụ "Nhà Trần" — để lọc ngân hàng và mở rộng sang môn/bài khác.</summary>
    public string? Topic { get; init; }
    public required string Prompt { get; init; }
    public string? Passage { get; init; }
    public List<OptionDto>? Options { get; init; }
    public string? CorrectOptionId { get; init; }
    public List<OptionDto>? Items { get; init; }
    public List<string>? CorrectOrder { get; init; }
    public ErrorCode? OrderErrorCode { get; init; }
    public List<string>? KeyPoints { get; init; }
    public string? SampleAnswer { get; init; }
    public string? GraderNote { get; init; }
    public string? Hint { get; init; }
}

/// <summary>Thang 7/2/1, total làm tròn 0,5.</summary>
public sealed record RubricScore(double Content, double Focus, double Expression, double Total);

public sealed record AttemptAnswer
{
    public string? OptionId { get; init; }
    public List<string>? Order { get; init; }
    public string? Text { get; init; }
    public string? AudioUri { get; init; }
}

public sealed record AttemptDto
{
    public required string Id { get; init; }
    public required string StudentId { get; init; }
    public required string QuestionId { get; init; }
    public required AttemptAnswer Answer { get; init; }
    public required string StartedAt { get; init; }
    public required string SubmittedAt { get; init; }
    public long DurationMs { get; init; }
    public bool? Correct { get; init; }
    public RubricScore? Rubric { get; init; }
    public AttemptResult? Result { get; init; }
    public List<ErrorCode> ErrorCodes { get; init; } = [];
    public GradingStatus GradingStatus { get; init; }
    public bool Synced { get; init; }

    // ---- Trường MỞ RỘNG ngoài design.md (client TS bỏ qua được) ----
    /// <summary>Lý do ngắn của AI cho từng tiêu chí, ví dụ "Thiếu ý 1". Chỉ trả cho giáo viên.</summary>
    public GradingNotes? GradingNotes { get; init; }
}

public sealed record GradingNotes(string? Content, string? Focus, string? Expression, string? Summary);

public sealed record WeeklySnapshotDto(
    string StudentId,
    string WeekStart,
    Dictionary<SkillCode, int?> Scores,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.Never)] double? Average);

public sealed record TeacherOverride(StatusColor Color, string Reason);

public sealed record StudentStatusDto
{
    public required string StudentId { get; init; }
    public required StatusColor Color { get; init; }
    public required string Reason { get; init; }
    /// <summary>null = tuần đầu (luôn xuất hiện trong JSON, kể cả khi null).</summary>
    [JsonIgnore(Condition = JsonIgnoreCondition.Never)]
    public Trend? Trend { get; init; }
    [JsonIgnore(Condition = JsonIgnoreCondition.Never)]
    public double? Average { get; init; }
    public TeacherOverride? OverriddenByTeacher { get; init; }
}

public sealed record UserDto
{
    public required string Id { get; init; }
    public required Role Role { get; init; }
    public required string FullName { get; init; }
    public required string Username { get; init; }
    public bool MustChangePassword { get; init; }
    public List<string> ClassIds { get; init; } = [];
    public string? DateOfBirth { get; init; }
}

public sealed record ClassRoomDto(string Id, string Name, string TeacherId, List<string> StudentIds);

public sealed record ProposalDto
{
    public required string Id { get; init; }
    public required ProposalKind Kind { get; init; }
    public required List<string> StudentIds { get; init; }
    public required string Title { get; init; }
    public required string Body { get; init; }
    public required string CreatedAt { get; init; }
    public required ProposalDecision Decision { get; init; }
    public string? RejectReason { get; init; }
    public string? EditedBody { get; init; }

    // ---- Trường MỞ RỘNG (task 11-20-weekly-adaptive). Đề xuất của seed cũ không có. ----
    /// <summary>Tuần áp dụng (thứ Hai, yyyy-MM-dd).</summary>
    public string? WeekStart { get; init; }
    /// <summary>Thông tin có cấu trúc của đề xuất do hệ thống sinh theo luật.</summary>
    public ProposalData? Data { get; init; }
}

/// <summary>Nội dung có cấu trúc của đề xuất. Trường nào không dùng cho loại đề xuất đó thì null.</summary>
public sealed record ProposalData
{
    /// <summary>WEEKLY_PLAN / SUPPORT_LEVEL: kỹ năng cần tập trung.</summary>
    public SkillCode? Skill { get; init; }
    /// <summary>WEEKLY_PLAN: số bài trong tuần.</summary>
    public int? Count { get; init; }
    /// <summary>WEEKLY_PLAN / SUPPORT_LEVEL: bậc độ khó 1–3.</summary>
    public int? Level { get; init; }
    public SupportMode? Support { get; init; }
    /// <summary>Điểm năng lực của kỹ năng lúc đề xuất.</summary>
    public int? Score { get; init; }
    /// <summary>GROUP_REVIEW: mã lỗi chung của nhóm.</summary>
    public ErrorCode? ErrorCode { get; init; }
    /// <summary>GROUP_REVIEW: hạn nộp (số ngày).</summary>
    public int? DueInDays { get; init; }
    /// <summary>SUPPORT_LEVEL: tuần trước đã đề xuất cùng kỹ năng nhưng giáo viên không áp dụng.</summary>
    public bool? RepeatedFromLastWeek { get; init; }
    /// <summary>WEEKLY_PLAN: phần giáo viên chỉnh khi bấm [Chỉnh sửa].</summary>
    public EditedPlan? Edited { get; init; }
}

public sealed record EditedPlan(int Count, int? Level = null, SupportMode? Support = null);
