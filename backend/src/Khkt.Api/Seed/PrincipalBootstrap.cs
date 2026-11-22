using Khkt.Api.Data;
using Khkt.Api.Domain;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Khkt.Api.Seed;

/// <summary>
/// Tạo tài khoản ban giám hiệu đầu tiên từ cấu hình <c>Bootstrap:PrincipalUsername</c>, <c>Bootstrap:PrincipalPassword</c>,
/// <c>Bootstrap:PrincipalFullName</c>. Chỉ tạo khi chưa có tên đăng nhập đó; bắt đổi mật khẩu ở lần đăng nhập đầu.
/// Không ghi log mật khẩu.
/// </summary>
public sealed class PrincipalBootstrap(AppDbContext db, IPasswordHasher<UserEntity> hasher, IConfiguration config, ILogger<PrincipalBootstrap> log)
{
    public async Task EnsurePrincipalAsync(CancellationToken ct = default)
    {
        var username = config["Bootstrap:PrincipalUsername"]?.Trim().ToLowerInvariant();
        var password = config["Bootstrap:PrincipalPassword"];
        if (string.IsNullOrEmpty(username) || string.IsNullOrEmpty(password)) return;
        if (await db.Users.AnyAsync(u => u.Username == username, ct)) return;
        if (password.Length < Endpoints.AuthService.MinPasswordLength)
        {
            log.LogWarning("Bỏ qua tạo tài khoản ban giám hiệu: Bootstrap:PrincipalPassword cần ít nhất {Min} ký tự.",
                Endpoints.AuthService.MinPasswordLength);
            return;
        }

        var fullName = config["Bootstrap:PrincipalFullName"]?.Trim();
        var user = new UserEntity
        {
            Id = $"bgh-{Guid.NewGuid():N}",
            Role = Role.PRINCIPAL,
            FullName = string.IsNullOrEmpty(fullName) ? "Ban giám hiệu" : fullName,
            Username = username,
            PasswordHash = "",
            MustChangePassword = true,
            // Ban giám hiệu xem được mọi lớp (lớp tạo sau cũng được thêm vào, xem AccountService.CreateClassAsync).
            ClassIds = await db.Classes.AsNoTracking().Select(c => c.Id).ToListAsync(ct),
        };
        user.PasswordHash = hasher.HashPassword(user, password);
        db.Users.Add(user);
        await db.SaveChangesAsync(ct);
        log.LogInformation("Đã tạo tài khoản ban giám hiệu {Username} từ cấu hình (bắt đổi mật khẩu lần đầu).", username);
    }
}
