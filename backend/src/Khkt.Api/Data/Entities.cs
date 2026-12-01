using Khkt.Api.Domain;

namespace Khkt.Api.Data;

public sealed class UserEntity
{
    public required string Id { get; set; }
    public Role Role { get; set; }
    public required string FullName { get; set; }
    public required string Username { get; set; }
    public required string PasswordHash { get; set; }
    public bool MustChangePassword { get; set; }
    /// <summary>Tăng mỗi lần đổi mật khẩu; JWT mang claim "tv" phải khớp, không thì bị từ chối (thu hồi token cũ).</summary>
    public int TokenVersion { get; set; }
    public string? DateOfBirth { get; set; }
    public List<string> ClassIds { get; set; } = [];
    /// <summary>Tài khoản bị khoá (học sinh bị gỡ khỏi lớp): không đăng nhập được, token cũ bị từ chối. Không xoá cứng.</summary>
    public DateTimeOffset? DisabledAt { get; set; }

    public UserDto ToDto() => new()
    {
        Id = Id, Role = Role, FullName = FullName, Username = Username,
        MustChangePassword = MustChangePassword, ClassIds = [.. ClassIds], DateOfBirth = DateOfBirth,
    };
}

public sealed class ClassEntity
{
    public required string Id { get; set; }
    public required string Name { get; set; }
    public required string TeacherId { get; set; }
    public List<string> StudentIds { get; set; } = [];

    public ClassRoomDto ToDto() => new(Id, Name, TeacherId, [.. StudentIds]);
}

/// <summary>Câu hỏi lưu nguyên dạng JSON của kiểu Question (TS) để không lệch hợp đồng.</summary>
public sealed class QuestionEntity
{
    public required string Id { get; set; }
    public required QuestionDto Data { get; set; }
    /// <summary>
    /// BGH ẩn câu toàn trường: không lớp nào được giao trong luyện tập nữa; bài làm cũ và bài đánh giá đầu vào giữ nguyên.
    /// Giáo viên ẩn câu chỉ cho lớp mình thì lưu ở <see cref="QuestionHideEntity"/>.
    /// </summary>
    public bool Hidden { get; set; }
    /// <summary>Người nhập câu (giáo viên/BGH). null = nội dung có sẵn (seed).</summary>
    public string? CreatedBy { get; set; }
    public DateTimeOffset? CreatedAt { get; set; }
    /// <summary>
    /// Giáo viên sở hữu câu riêng: chỉ giao cho học sinh các lớp giáo viên này đang phụ trách.
    /// null = câu chung (nội dung có sẵn hoặc BGH nhập), giao cho mọi lớp.
    /// </summary>
    public string? OwnerTeacherId { get; set; }
}

/// <summary>Giáo viên ẩn một câu (chung hoặc của mình) với các lớp của mình; lớp giáo viên khác không bị ảnh hưởng.</summary>
public sealed class QuestionHideEntity
{
    public required string TeacherId { get; set; }
    public required string QuestionId { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
}

public sealed class AssessmentEntity
{
    public required string Id { get; set; }
    public required string Title { get; set; }
    public List<string> QuestionIds { get; set; } = [];
}

public sealed class AttemptEntity
{
    public required string Id { get; set; }
    public required string StudentId { get; set; }
    public required string QuestionId { get; set; }
    public required AttemptAnswer Answer { get; set; }
    public required string StartedAt { get; set; }
    public required string SubmittedAt { get; set; }
    /// <summary>Bản UTC của SubmittedAt để sắp xếp/lọc theo tuần.</summary>
    public DateTimeOffset SubmittedAtUtc { get; set; }
    public long DurationMs { get; set; }
    public bool? Correct { get; set; }
    public RubricScore? Rubric { get; set; }
    public AttemptResult? Result { get; set; }
    public List<ErrorCode> ErrorCodes { get; set; } = [];
    public GradingStatus GradingStatus { get; set; }
    public DateTimeOffset ReceivedAt { get; set; }
    public GradingNotes? GradingNotes { get; set; }
    /// <summary>Số lần đã thử chấm (lỗi mạng/API) — quá giới hạn thì NEEDS_REVIEW.</summary>
    public int GradingTries { get; set; }

    // Ghi âm (chỉ SPEAK): đường dẫn tương đối trong thư mục ghi âm, xoá sau 30 ngày.
    public string? AudioPath { get; set; }
    public DateTimeOffset? AudioSavedAt { get; set; }
    public string? Transcript { get; set; }

    public string? ReviewedBy { get; set; }
    public DateTimeOffset? ReviewedAt { get; set; }

    public AttemptDto ToDto(bool includeTeacherFields) => new()
    {
        Id = Id,
        StudentId = StudentId,
        QuestionId = QuestionId,
        Answer = Answer,
        StartedAt = StartedAt,
        SubmittedAt = SubmittedAt,
        DurationMs = DurationMs,
        Correct = Correct,
        Rubric = Rubric,
        Result = Result,
        // AttemptDto chỉ trả cho giáo viên/BGH (hoặc dùng nội bộ). Payload gửi học sinh dùng GradingUpdateDto /
        // AudioUploadResult — không có mã lỗi.
        ErrorCodes = [.. ErrorCodes],
        GradingStatus = GradingStatus,
        Synced = true,
        GradingNotes = includeTeacherFields ? GradingNotes : null,
    };
}

public static class SnapshotSource
{
    /// <summary>Dữ liệu demo.</summary>
    public const string Seed = "SEED";
    /// <summary>Tạo từ bài đánh giá đầu vào (tính lại mỗi khi có bài mới được chấm, trong tuần đầu).</summary>
    public const string Placement = "PLACEMENT";
    /// <summary>Job chốt điểm tuần (sáng thứ Hai). Không bị ghi đè nữa.</summary>
    public const string Weekly = "WEEKLY";
    /// <summary>Giáo viên bấm "Đánh giá lại" (tuần hiện tại). Bị job chốt tuần ghi đè.</summary>
    public const string Manual = "MANUAL";
}

public sealed class WeeklySnapshotEntity
{
    public required string StudentId { get; set; }
    /// <summary>ISO yyyy-MM-dd, thứ Hai.</summary>
    public required string WeekStart { get; set; }
    public Dictionary<SkillCode, int?> Scores { get; set; } = [];
    public double? Average { get; set; }
    public string Source { get; set; } = SnapshotSource.Seed;
    /// <summary>
    /// Số bài được giao / đã làm của tuần tại lúc ghi điểm (K17). Màu đọc từ đây nên không đổi sau từng bài.
    /// null (dữ liệu seed, điểm đầu vào) → dùng bảng week_progress nếu có.
    /// </summary>
    public int? Assigned { get; set; }
    public int? Completed { get; set; }

    public WeeklySnapshotDto ToDto() => new(StudentId, WeekStart, Skills.All.ToDictionary(s => s, s => Scores.GetValueOrDefault(s)), Average);
}

public sealed class WeekProgressEntity
{
    public required string StudentId { get; set; }
    public required string WeekStart { get; set; }
    public int Assigned { get; set; }
    public int Completed { get; set; }
}

public sealed class StatusOverrideEntity
{
    public required string StudentId { get; set; }
    public StatusColor Color { get; set; }
    public required string Reason { get; set; }
    /// <summary>Màu GV đổi chỉ giữ tới lần đánh giá lại tuần sau.</summary>
    public required string WeekStart { get; set; }
    public required string TeacherId { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
}

public sealed class ProposalEntity
{
    public required string Id { get; set; }
    public ProposalKind Kind { get; set; }
    public List<string> StudentIds { get; set; } = [];
    public required string Title { get; set; }
    public required string Body { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public ProposalDecision Decision { get; set; }
    public string? RejectReason { get; set; }
    public string? EditedBody { get; set; }
    public string? DecidedBy { get; set; }
    public DateTimeOffset? DecidedAt { get; set; }
    /// <summary>Tuần áp dụng (thứ Hai). null với đề xuất của seed cũ → coi là tuần chứa CreatedAt.</summary>
    public string? WeekStart { get; set; }
    /// <summary>Nội dung có cấu trúc (JSON). null với đề xuất của seed cũ.</summary>
    public ProposalData? Data { get; set; }

    /// <summary>Tuần của đề xuất dùng để chống trùng / tính kế hoạch hiệu lực.</summary>
    public string EffectiveWeek => WeekStart ?? WeekClock.WeekOf(CreatedAt);

    public ProposalDto ToDto() => new()
    {
        Id = Id, Kind = Kind, StudentIds = [.. StudentIds], Title = Title, Body = Body,
        CreatedAt = CreatedAt.UtcDateTime.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'"),
        Decision = Decision, RejectReason = RejectReason, EditedBody = EditedBody,
        WeekStart = WeekStart, Data = Data,
    };
}

/// <summary>Mốc đã chốt điểm tuần của một lớp (job chạy idempotent theo bảng này).</summary>
public sealed class WeeklyCloseEntity
{
    public required string ClassId { get; set; }
    public required string WeekStart { get; set; }
    public DateTimeOffset ClosedAt { get; set; }
    /// <summary>true = chỉ ghi mốc lần đầu (không chốt điểm, không sinh đề xuất).</summary>
    public bool Baseline { get; set; }
    public int ProposalsCreated { get; set; }
}

/// <summary>K6: kết quả chấm theo hash (câu hỏi + câu trả lời) để chấm lại cùng bài ra cùng điểm.</summary>
public sealed class GradingCacheEntity
{
    public required string Hash { get; set; }
    public RubricScore? Rubric { get; set; }
    public List<ErrorCode> ErrorCodes { get; set; } = [];
    public GradingNotes? Notes { get; set; }
    public GradingStatus Status { get; set; }
    public required string GraderName { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
}
