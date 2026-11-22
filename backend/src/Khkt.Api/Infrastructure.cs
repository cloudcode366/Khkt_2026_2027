using System.Globalization;
using System.Security.Claims;
using Khkt.Api.Data;
using Khkt.Api.Domain;
using Microsoft.EntityFrameworkCore;

namespace Khkt.Api;

/// <summary>Lỗi nghiệp vụ trả về client dạng ProblemDetails (detail = thông báo tiếng Việt hiển thị được).</summary>
public sealed class ApiException(int status, string message) : Exception(message)
{
    public int Status { get; } = status;

    public static ApiException BadRequest(string m) => new(StatusCodes.Status400BadRequest, m);
    public static ApiException Unauthorized(string m) => new(StatusCodes.Status401Unauthorized, m);
    public static ApiException Forbidden(string m = "Bạn không có quyền thực hiện thao tác này.") => new(StatusCodes.Status403Forbidden, m);
    public static ApiException NotFound(string m) => new(StatusCodes.Status404NotFound, m);
    public static ApiException Conflict(string m) => new(StatusCodes.Status409Conflict, m);
    public static ApiException TooManyRequests(string m) => new(StatusCodes.Status429TooManyRequests, m);
}

public static class Claims
{
    public const string Sub = "sub";
    public const string Role = "role";
    public const string Name = "name";
    /// <summary>Phiên bản token (UserEntity.TokenVersion). Đổi mật khẩu tăng số này → token cũ hết hiệu lực.</summary>
    public const string TokenVersion = "tv";

    public static string? UserId(this ClaimsPrincipal p) => p.FindFirstValue(Sub);
}

/// <summary>Tuần hiện tại (thứ Hai, giờ Việt Nam). Có thể ghim bằng cấu hình <c>Demo:CurrentWeek</c> (yyyy-MM-dd).</summary>
public sealed class WeekClock(TimeProvider time, IConfiguration config)
{
    private static readonly TimeZoneInfo Vn = FindVnZone();

    private static TimeZoneInfo FindVnZone()
    {
        foreach (var id in new[] { "Asia/Ho_Chi_Minh", "SE Asia Standard Time" })
        {
            try { return TimeZoneInfo.FindSystemTimeZoneById(id); } catch (TimeZoneNotFoundException) { }
        }
        return TimeZoneInfo.CreateCustomTimeZone("VN", TimeSpan.FromHours(7), "VN", "VN");
    }

    public DateTimeOffset Now => time.GetUtcNow();

    public DateOnly Today => DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(time.GetUtcNow(), Vn).DateTime);

    public string CurrentWeek
    {
        get
        {
            var pinned = config["Demo:CurrentWeek"];
            if (!string.IsNullOrWhiteSpace(pinned)) return pinned;
            return WeekStartOf(Today);
        }
    }

    public static string WeekStartOf(DateOnly d)
    {
        var offset = ((int)d.DayOfWeek + 6) % 7; // Thứ Hai = 0
        return d.AddDays(-offset).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    }

    /// <summary>Tuần (thứ Hai) cách tuần <paramref name="weekStart"/> n tuần (n âm = lùi lại).</summary>
    public static string AddWeeks(string weekStart, int n) =>
        ParseWeek(weekStart).AddDays(7 * n).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

    private static DateOnly ParseWeek(string weekStart) => DateOnly.ParseExact(weekStart, "yyyy-MM-dd", CultureInfo.InvariantCulture);

    /// <summary>Khoảng UTC [thứ Hai 00:00, thứ Hai tuần sau 00:00) giờ VN của tuần.</summary>
    public static (DateTimeOffset Start, DateTimeOffset End) WeekRangeUtc(string weekStart)
    {
        var d = ParseWeek(weekStart);
        var local = new DateTime(d.Year, d.Month, d.Day, 0, 0, 0, DateTimeKind.Unspecified);
        var start = new DateTimeOffset(local, Vn.GetUtcOffset(local)).ToUniversalTime();
        return (start, start.AddDays(7));
    }

    /// <summary>Tuần (thứ Hai, giờ VN) chứa thời điểm <paramref name="instant"/>.</summary>
    public static string WeekOf(DateTimeOffset instant) =>
        WeekStartOf(DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(instant, Vn).DateTime));

    /// <summary>"16/11" — ngày thứ Hai của tuần, dùng trong câu chữ đề xuất.</summary>
    public static string ShortDate(string weekStart) => ParseWeek(weekStart).ToString("dd/MM", CultureInfo.InvariantCulture);

    /// <summary>07:00 giờ VN của ngày cách hôm nay n ngày (dùng cho seed đề xuất).</summary>
    public DateTimeOffset DaysAgoAt7(int n)
    {
        var d = Today.AddDays(-n);
        var local = new DateTime(d.Year, d.Month, d.Day, 7, 0, 0, DateTimeKind.Unspecified);
        return new DateTimeOffset(local, Vn.GetUtcOffset(local)).ToUniversalTime();
    }
}

/// <summary>Kiểm tra quyền theo vai trò và phạm vi lớp. Mọi endpoint đều đi qua đây.</summary>
public sealed class AccessService(AppDbContext db)
{
    public async Task<UserEntity> RequireUser(ClaimsPrincipal principal, CancellationToken ct)
    {
        var id = principal.UserId() ?? throw ApiException.Unauthorized("Phiên đăng nhập không hợp lệ.");
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == id, ct)
            ?? throw ApiException.Unauthorized("Tài khoản không còn tồn tại.");
        if (user.DisabledAt is not null) throw ApiException.Unauthorized(Endpoints.AuthService.DisabledMessage);
        return user;
    }

    public static void RequireRole(UserEntity actor, params Role[] roles)
    {
        if (!roles.Contains(actor.Role)) throw ApiException.Forbidden();
    }

    public static bool IsStaff(UserEntity u) => u.Role is Role.TEACHER or Role.PRINCIPAL;

    public async Task<ClassEntity> RequireClass(UserEntity actor, string classId, CancellationToken ct)
    {
        if (!IsStaff(actor) || !actor.ClassIds.Contains(classId)) throw ApiException.Forbidden();
        return await db.Classes.FirstOrDefaultAsync(c => c.Id == classId, ct) ?? throw ApiException.NotFound("Không tìm thấy lớp.");
    }

    /// <summary>Lớp của học sinh mà actor (GV/BGH) phụ trách, hoặc null nếu không có quyền.</summary>
    public async Task<bool> StaffCanSeeStudent(UserEntity actor, string studentId, CancellationToken ct)
    {
        if (!IsStaff(actor)) return false;
        var classes = await db.Classes.AsNoTracking().ToListAsync(ct);
        return classes.Any(c => actor.ClassIds.Contains(c.Id) && c.StudentIds.Contains(studentId));
    }

    /// <summary>Học sinh xem chính mình; GV/BGH xem học sinh trong lớp mình.</summary>
    public async Task RequireCanSeeStudent(UserEntity actor, string studentId, CancellationToken ct)
    {
        if (actor.Role == Role.STUDENT && actor.Id == studentId) return;
        if (!await StaffCanSeeStudent(actor, studentId, ct)) throw ApiException.Forbidden();
    }

    /// <summary>Chỉ giáo viên của lớp có học sinh đó.</summary>
    public async Task RequireTeacherOfStudent(UserEntity actor, string studentId, CancellationToken ct)
    {
        RequireRole(actor, Role.TEACHER);
        if (!await StaffCanSeeStudent(actor, studentId, ct)) throw ApiException.Forbidden();
    }
}
