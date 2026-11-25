using System.Globalization;
using System.Text.RegularExpressions;
using Khkt.Api.Auth;
using Khkt.Api.Data;
using Khkt.Api.Domain;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Khkt.Api.Endpoints;

/// <param name="DateOfBirth">yyyy-MM-dd (cùng định dạng với User.dateOfBirth).</param>
public sealed record StudentAccountDto(string Id, string FullName, string Username, string? DateOfBirth, bool MustChangePassword);
public sealed record NewStudent(string? FullName, string? DateOfBirth);
public sealed record AddStudentsRequest(List<NewStudent>? Students);
/// <summary>Tài khoản vừa tạo. <c>TempPassword</c> chỉ trả về một lần, server không lưu dạng rõ.</summary>
public sealed record CreatedAccount(string Id, string FullName, string Username, string TempPassword);
public sealed record AddStudentsResponse(List<CreatedAccount> Created);
public sealed record ResetPasswordResponse(string Username, string TempPassword);
public sealed record TeacherDto(string Id, string FullName, string Username, bool MustChangePassword, List<string> ClassIds);
public sealed record CreateTeacherRequest(string? FullName, string? Username);
public sealed record PrincipalDto(string Id, string FullName, string Username, bool MustChangePassword);
public sealed record CreatePrincipalRequest(string? FullName, string? Username);
public sealed record ClassRequest(string? Name, string? TeacherId);

/// <summary>
/// Quản lý tài khoản và lớp:
/// - Giáo viên (lớp mình) và BGH: danh sách học sinh, thêm hàng loạt, cấp lại mật khẩu, gỡ (khoá) học sinh.
/// - BGH: tạo giáo viên / BGH khác, cấp lại mật khẩu giáo viên / BGH khác, tạo lớp, đổi tên / đổi giáo viên của lớp.
/// BGH luôn có mọi lớp trong <c>ClassIds</c> (lớp mới được thêm vào mọi tài khoản BGH).
/// </summary>
public sealed partial class AccountService(AppDbContext db, AccessService access, IPasswordHasher<UserEntity> hasher, LoginThrottle throttle, WeekClock clock)
{
    public const int MaxStudentsPerBatch = 60;
    public const int MinFullNameLength = 2;
    public const int MaxFullNameLength = 80;
    public const int MaxClassNameLength = 50;
    public const int MinUsernameLength = 3;
    public const int MaxUsernameLength = 32;

    [GeneratedRegex("^[a-z0-9._-]+$")]
    private static partial Regex UsernamePattern();

    [GeneratedRegex(@"\s+")]
    private static partial Regex Spaces();

    // ---------------- Học sinh của lớp ----------------

    public async Task<List<StudentAccountDto>> ListStudentsAsync(UserEntity actor, string classId, CancellationToken ct)
    {
        var cls = await access.RequireClass(actor, classId, ct);
        var students = await db.Users.AsNoTracking().Where(u => cls.StudentIds.Contains(u.Id) && u.DisabledAt == null).ToListAsync(ct);
        var vi = StringComparer.Create(CultureInfo.GetCultureInfo("vi-VN"), CompareOptions.IgnoreCase);
        return students
            .OrderBy(s => LastWord(s.FullName), vi).ThenBy(s => s.FullName, vi)
            .Select(s => new StudentAccountDto(s.Id, s.FullName, s.Username, s.DateOfBirth, s.MustChangePassword))
            .ToList();
    }

    public async Task<AddStudentsResponse> AddStudentsAsync(UserEntity actor, string classId, AddStudentsRequest body, CancellationToken ct)
    {
        var cls = await access.RequireClass(actor, classId, ct);
        var input = body.Students ?? [];
        if (input.Count == 0) throw ApiException.BadRequest("Danh sách học sinh đang trống.");
        if (input.Count > MaxStudentsPerBatch) throw ApiException.BadRequest($"Mỗi lần thêm tối đa {MaxStudentsPerBatch} học sinh.");

        var rows = input.Select((s, i) => (FullName: CleanFullName(s.FullName, $"Dòng {i + 1}: "), DateOfBirth: CleanDateOfBirth(s.DateOfBirth, i + 1))).ToList();

        var taken = (await db.Users.AsNoTracking().Select(u => u.Username).ToListAsync(ct)).ToHashSet(StringComparer.Ordinal);
        var created = new List<CreatedAccount>();
        var users = new List<UserEntity>();
        foreach (var (fullName, dob) in rows)
        {
            var user = new UserEntity
            {
                Id = $"hs-{Guid.NewGuid():N}",
                Role = Role.STUDENT,
                FullName = fullName,
                Username = UsernameGenerator.Unique(UsernameGenerator.Base(fullName), taken),
                PasswordHash = "",
                MustChangePassword = true,
                DateOfBirth = dob,
                ClassIds = [cls.Id],
            };
            users.Add(user);
            created.Add(new CreatedAccount(user.Id, user.FullName, user.Username, TempPassword.Generate()));
        }
        // PBKDF2 chậm (~0,1 s/lần) → băm song song cho cả lô.
        Parallel.For(0, users.Count, i => users[i].PasswordHash = hasher.HashPassword(users[i], created[i].TempPassword));

        db.Users.AddRange(users);
        cls.StudentIds = [.. cls.StudentIds, .. users.Select(u => u.Id)];
        await SaveAsync(ct);
        return new AddStudentsResponse(created);
    }

    /// <summary>Gỡ học sinh khỏi lớp: khoá tài khoản (không xoá cứng), bỏ khỏi danh sách lớp; bài làm cũ giữ nguyên.</summary>
    public async Task RemoveStudentAsync(UserEntity actor, string classId, string studentId, CancellationToken ct)
    {
        var cls = await access.RequireClass(actor, classId, ct);
        if (!cls.StudentIds.Contains(studentId)) throw ApiException.NotFound("Không tìm thấy học sinh trong lớp.");
        var student = await db.Users.FirstOrDefaultAsync(u => u.Id == studentId && u.Role == Role.STUDENT, ct)
            ?? throw ApiException.NotFound("Không tìm thấy học sinh.");

        cls.StudentIds = cls.StudentIds.Where(id => id != studentId).ToList();
        student.ClassIds = student.ClassIds.Where(id => id != classId).ToList();
        student.DisabledAt ??= clock.Now;
        student.TokenVersion++; // token cũ bị từ chối ngay
        await db.SaveChangesAsync(ct);
    }

    // ---------------- Cấp lại mật khẩu ----------------

    /// <summary>
    /// Giáo viên: học sinh lớp mình. BGH: học sinh, giáo viên và BGH khác (không cấp cho chính mình — tự đổi mật khẩu).
    /// Mật khẩu tạm mới, bắt đổi lại, đăng xuất mọi phiên cũ.
    /// </summary>
    public async Task<ResetPasswordResponse> ResetPasswordAsync(UserEntity actor, string userId, CancellationToken ct)
    {
        if (!AccessService.IsStaff(actor)) throw ApiException.Forbidden();
        var target = await db.Users.FirstOrDefaultAsync(u => u.Id == userId, ct) ?? throw ApiException.NotFound("Không tìm thấy người dùng.");
        var allowed = target.Role switch
        {
            Role.STUDENT => actor.Role == Role.PRINCIPAL || await access.StaffCanSeeStudent(actor, target.Id, ct),
            Role.TEACHER => actor.Role == Role.PRINCIPAL,
            Role.PRINCIPAL => actor.Role == Role.PRINCIPAL && actor.Id != target.Id,
            _ => false,
        };
        if (!allowed) throw ApiException.Forbidden();
        if (target.DisabledAt is not null) throw ApiException.Conflict("Tài khoản này đã bị khoá.");

        var password = TempPassword.Generate();
        target.PasswordHash = hasher.HashPassword(target, password);
        target.MustChangePassword = true;
        target.TokenVersion++;
        await db.SaveChangesAsync(ct);
        throttle.Unlock(target.Username);
        return new ResetPasswordResponse(target.Username, password);
    }

    // ---------------- Ban giám hiệu: giáo viên ----------------

    public async Task<List<TeacherDto>> ListTeachersAsync(UserEntity actor, CancellationToken ct)
    {
        AccessService.RequireRole(actor, Role.PRINCIPAL);
        var teachers = await db.Users.AsNoTracking().Where(u => u.Role == Role.TEACHER && u.DisabledAt == null).ToListAsync(ct);
        var vi = StringComparer.Create(CultureInfo.GetCultureInfo("vi-VN"), CompareOptions.IgnoreCase);
        return teachers
            .OrderBy(t => LastWord(t.FullName), vi).ThenBy(t => t.FullName, vi)
            .Select(t => new TeacherDto(t.Id, t.FullName, t.Username, t.MustChangePassword, [.. t.ClassIds]))
            .ToList();
    }

    public async Task<CreatedAccount> CreateTeacherAsync(UserEntity actor, CreateTeacherRequest body, CancellationToken ct)
    {
        AccessService.RequireRole(actor, Role.PRINCIPAL);
        return await CreateStaffAsync(Role.TEACHER, "gv", body.FullName, body.Username, [], ct);
    }

    // ---------------- Ban giám hiệu: tài khoản BGH ----------------

    public async Task<List<PrincipalDto>> ListPrincipalsAsync(UserEntity actor, CancellationToken ct)
    {
        AccessService.RequireRole(actor, Role.PRINCIPAL);
        var principals = await db.Users.AsNoTracking().Where(u => u.Role == Role.PRINCIPAL && u.DisabledAt == null).ToListAsync(ct);
        var vi = StringComparer.Create(CultureInfo.GetCultureInfo("vi-VN"), CompareOptions.IgnoreCase);
        return principals
            .OrderBy(p => LastWord(p.FullName), vi).ThenBy(p => p.FullName, vi)
            .Select(p => new PrincipalDto(p.Id, p.FullName, p.Username, p.MustChangePassword))
            .ToList();
    }

    /// <summary>BGH mới xem được mọi lớp hiện có (lớp tạo sau tự thêm, xem <see cref="CreateClassAsync"/>).</summary>
    public async Task<CreatedAccount> CreatePrincipalAsync(UserEntity actor, CreatePrincipalRequest body, CancellationToken ct)
    {
        AccessService.RequireRole(actor, Role.PRINCIPAL);
        var classIds = await db.Classes.AsNoTracking().Select(c => c.Id).ToListAsync(ct);
        return await CreateStaffAsync(Role.PRINCIPAL, "bgh", body.FullName, body.Username, classIds, ct);
    }

    /// <summary>Tạo tài khoản giáo viên / BGH: username tuỳ chọn (trống → tự sinh), mật khẩu tạm chỉ trả một lần.</summary>
    private async Task<CreatedAccount> CreateStaffAsync(Role role, string idPrefix, string? rawFullName, string? rawUsername,
        List<string> classIds, CancellationToken ct)
    {
        var fullName = CleanFullName(rawFullName, "");
        string username;
        var requested = rawUsername?.Trim().ToLowerInvariant();
        if (!string.IsNullOrEmpty(requested))
        {
            if (requested.Length < MinUsernameLength || requested.Length > MaxUsernameLength || !UsernamePattern().IsMatch(requested))
                throw ApiException.BadRequest(
                    $"Tên đăng nhập dài {MinUsernameLength}–{MaxUsernameLength} ký tự, chỉ gồm chữ không dấu, số, dấu chấm, gạch dưới, gạch ngang.");
            if (await db.Users.AnyAsync(u => u.Username == requested, ct)) throw ApiException.Conflict("Tên đăng nhập này đã có người dùng.");
            username = requested;
        }
        else
        {
            var taken = (await db.Users.AsNoTracking().Select(u => u.Username).ToListAsync(ct)).ToHashSet(StringComparer.Ordinal);
            username = UsernameGenerator.Unique(UsernameGenerator.Base(fullName), taken);
        }

        var password = TempPassword.Generate();
        var user = new UserEntity
        {
            Id = $"{idPrefix}-{Guid.NewGuid():N}",
            Role = role,
            FullName = fullName,
            Username = username,
            PasswordHash = "",
            MustChangePassword = true,
            ClassIds = classIds,
        };
        user.PasswordHash = hasher.HashPassword(user, password);
        db.Users.Add(user);
        await SaveAsync(ct);
        return new CreatedAccount(user.Id, user.FullName, user.Username, password);
    }

    // ---------------- Ban giám hiệu: lớp ----------------

    public async Task<ClassRoomDto> CreateClassAsync(UserEntity actor, ClassRequest body, CancellationToken ct)
    {
        AccessService.RequireRole(actor, Role.PRINCIPAL);
        var name = await CleanClassNameAsync(body.Name, null, ct);
        var teacher = await RequireTeacherAsync(body.TeacherId, ct);

        var cls = new ClassEntity { Id = $"class-{Guid.NewGuid():N}", Name = name, TeacherId = teacher.Id };
        db.Classes.Add(cls);
        teacher.ClassIds = [.. teacher.ClassIds, cls.Id];
        foreach (var principal in await db.Users.Where(u => u.Role == Role.PRINCIPAL).ToListAsync(ct))
            if (!principal.ClassIds.Contains(cls.Id)) principal.ClassIds = [.. principal.ClassIds, cls.Id];
        await db.SaveChangesAsync(ct);
        return cls.ToDto();
    }

    public async Task<ClassRoomDto> UpdateClassAsync(UserEntity actor, string classId, ClassRequest body, CancellationToken ct)
    {
        AccessService.RequireRole(actor, Role.PRINCIPAL);
        var cls = await db.Classes.FirstOrDefaultAsync(c => c.Id == classId, ct) ?? throw ApiException.NotFound("Không tìm thấy lớp.");
        if (body.Name is not null) cls.Name = await CleanClassNameAsync(body.Name, cls.Id, ct);
        if (!string.IsNullOrWhiteSpace(body.TeacherId) && body.TeacherId != cls.TeacherId)
        {
            var next = await RequireTeacherAsync(body.TeacherId, ct);
            var previous = await db.Users.FirstOrDefaultAsync(u => u.Id == cls.TeacherId, ct);
            if (previous is not null) previous.ClassIds = previous.ClassIds.Where(id => id != cls.Id).ToList();
            if (!next.ClassIds.Contains(cls.Id)) next.ClassIds = [.. next.ClassIds, cls.Id];
            cls.TeacherId = next.Id;
        }
        await db.SaveChangesAsync(ct);
        return cls.ToDto();
    }

    // ---------------- Kiểm tra dữ liệu ----------------

    private static string LastWord(string fullName) => fullName.Split(' ', StringSplitOptions.RemoveEmptyEntries).LastOrDefault() ?? fullName;

    private static string CleanFullName(string? raw, string prefix)
    {
        var name = Spaces().Replace(raw ?? "", " ").Trim();
        if (name.Length < MinFullNameLength || name.Length > MaxFullNameLength)
            throw ApiException.BadRequest($"{prefix}Họ và tên cần dài {MinFullNameLength}–{MaxFullNameLength} ký tự.");
        return name;
    }

    private string? CleanDateOfBirth(string? raw, int line)
    {
        var value = raw?.Trim();
        if (string.IsNullOrEmpty(value)) return null;
        if (!DateOnly.TryParseExact(value, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var d)
            || d.Year < 1900 || d > clock.Today)
            throw ApiException.BadRequest($"Dòng {line}: ngày sinh không hợp lệ.");
        return d.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    }

    private async Task<string> CleanClassNameAsync(string? raw, string? selfId, CancellationToken ct)
    {
        var name = Spaces().Replace(raw ?? "", " ").Trim();
        if (name.Length == 0 || name.Length > MaxClassNameLength)
            throw ApiException.BadRequest($"Tên lớp cần dài 1–{MaxClassNameLength} ký tự.");
        var names = await db.Classes.AsNoTracking().Where(c => c.Id != selfId).Select(c => c.Name).ToListAsync(ct);
        if (names.Any(n => string.Equals(n, name, StringComparison.OrdinalIgnoreCase))) throw ApiException.Conflict("Đã có lớp trùng tên.");
        return name;
    }

    private async Task<UserEntity> RequireTeacherAsync(string? teacherId, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(teacherId)) throw ApiException.BadRequest("Cần chọn giáo viên chủ nhiệm.");
        return await db.Users.FirstOrDefaultAsync(u => u.Id == teacherId && u.Role == Role.TEACHER && u.DisabledAt == null, ct)
            ?? throw ApiException.BadRequest("Không tìm thấy giáo viên.");
    }

    /// <summary>Hai yêu cầu tạo tài khoản cùng lúc có thể trùng tên đăng nhập (unique index) → 409, thử lại là được.</summary>
    private async Task SaveAsync(CancellationToken ct)
    {
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            throw ApiException.Conflict("Tên đăng nhập vừa bị trùng do có thao tác khác cùng lúc, vui lòng thử lại.");
        }
    }
}
