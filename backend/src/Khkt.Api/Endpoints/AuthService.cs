using Khkt.Api.Auth;
using Khkt.Api.Data;
using Khkt.Api.Domain;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Khkt.Api.Endpoints;

/// <summary>app: "MOBILE" (chỉ học sinh) hoặc "WEB" (chỉ giáo viên / BGH). Bỏ trống thì không giới hạn.</summary>
public sealed record LoginRequest(string? Username, string? Password, string? App);
public sealed record ChangePasswordRequest(string? OldPassword, string? NewPassword);
public sealed record AuthResponse(string Token, string ExpiresAt, UserDto User);

public sealed class AuthService(AppDbContext db, IPasswordHasher<UserEntity> hasher, TokenService tokens, LoginThrottle throttle)
{
    public const int MinPasswordLength = 6;
    public const string DisabledMessage = "Tài khoản đã bị khoá, em liên hệ giáo viên nhé.";
    private const int MaxUsernameLength = 100;

    /// <summary>Đăng nhập. Giới hạn theo IP và khoá tài khoản sau nhiều lần sai (<see cref="LoginThrottle"/>) → 429.</summary>
    public async Task<AuthResponse> LoginAsync(LoginRequest body, string clientIp, CancellationToken ct)
    {
        throttle.CountIpAttempt(clientIp);
        var username = body.Username?.Trim().ToLowerInvariant() ?? "";
        if (username.Length > MaxUsernameLength) username = username[..MaxUsernameLength];
        throttle.EnsureNotLocked(username);

        var user = await db.Users.FirstOrDefaultAsync(u => u.Username == username, ct);
        var ok = user is not null && !string.IsNullOrEmpty(body.Password)
            && hasher.VerifyHashedPassword(user, user.PasswordHash, body.Password) != PasswordVerificationResult.Failed;
        if (!ok)
        {
            throttle.RecordFailure(username); // lần sai thứ 5 → 429
            throw ApiException.Unauthorized("Tên đăng nhập hoặc mật khẩu chưa đúng.");
        }
        throttle.RecordSuccess(username);
        // Chỉ báo bị khoá sau khi mật khẩu đúng, để không lộ việc tài khoản có tồn tại hay không.
        if (user!.DisabledAt is not null) throw ApiException.Unauthorized(DisabledMessage);

        var app = body.App?.Trim().ToUpperInvariant();
        if (app == "MOBILE" && user!.Role != Role.STUDENT)
            throw ApiException.Forbidden("Tài khoản này dành cho thầy cô, vui lòng dùng trang web.");
        if (app == "WEB" && user!.Role == Role.STUDENT)
            throw ApiException.Forbidden("Tài khoản học sinh vui lòng đăng nhập trên ứng dụng điện thoại.");

        return Issue(user!);
    }

    /// <summary>
    /// K13: đổi mật khẩu (bắt buộc ở lần đăng nhập đầu). Thu hồi mọi token cũ, trả token mới kèm user đã bỏ cờ
    /// mustChangePassword — client phải dùng token mới ngay.
    /// </summary>
    public async Task<AuthResponse> ChangePasswordAsync(UserEntity user, ChangePasswordRequest body, CancellationToken ct)
    {
        if (string.IsNullOrEmpty(body.OldPassword)
            || hasher.VerifyHashedPassword(user, user.PasswordHash, body.OldPassword) == PasswordVerificationResult.Failed)
            throw ApiException.BadRequest("Mật khẩu hiện tại chưa đúng.");
        var next = body.NewPassword ?? "";
        if (next.Length < MinPasswordLength) throw ApiException.BadRequest($"Mật khẩu mới cần ít nhất {MinPasswordLength} ký tự.");
        if (next.Length > 128) throw ApiException.BadRequest("Mật khẩu mới quá dài.");
        if (next == body.OldPassword) throw ApiException.BadRequest("Mật khẩu mới phải khác mật khẩu cũ.");

        user.PasswordHash = hasher.HashPassword(user, next);
        user.MustChangePassword = false;
        user.TokenVersion++; // mọi token cũ (máy khác, phiên cũ) hết hiệu lực
        await db.SaveChangesAsync(ct);
        return Issue(user);
    }

    private AuthResponse Issue(UserEntity user)
    {
        var (token, expires) = tokens.Issue(user);
        return new AuthResponse(token, expires.UtcDateTime.ToString("O"), user.ToDto());
    }
}
