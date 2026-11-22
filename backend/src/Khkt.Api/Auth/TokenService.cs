using System.Security.Claims;
using System.Text;
using Khkt.Api.Data;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;

namespace Khkt.Api.Auth;

public sealed class JwtSettings
{
    public const string Issuer = "khkt2627";
    public const string Audience = "khkt2627-clients";
    public required SymmetricSecurityKey Key { get; init; }
    public TimeSpan Lifetime { get; init; } = TimeSpan.FromDays(7);

    /// <summary>
    /// Đọc JWT_SIGNING_KEY (≥ 32 ký tự). Thiếu khoá: môi trường Development/Testing tự sinh khoá tạm
    /// (token mất hiệu lực khi khởi động lại); môi trường khác thì dừng hẳn.
    /// </summary>
    public static JwtSettings FromConfiguration(IConfiguration config, IHostEnvironment env)
    {
        var raw = config["JWT_SIGNING_KEY"] ?? config["Jwt:SigningKey"];
        if (string.IsNullOrWhiteSpace(raw))
        {
            if (env.IsProduction()) throw new InvalidOperationException("Thiếu JWT_SIGNING_KEY.");
            raw = Convert.ToBase64String(System.Security.Cryptography.RandomNumberGenerator.GetBytes(48));
        }
        if (raw.Length < 32) throw new InvalidOperationException("JWT_SIGNING_KEY phải dài ít nhất 32 ký tự.");
        var hours = config.GetValue<int?>("Jwt:LifetimeHours") ?? 24 * 7;
        return new JwtSettings { Key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(raw)), Lifetime = TimeSpan.FromHours(hours) };
    }

    public TokenValidationParameters ValidationParameters() => new()
    {
        ValidIssuer = Issuer,
        ValidAudience = Audience,
        IssuerSigningKey = Key,
        NameClaimType = Claims.Name,
        RoleClaimType = Claims.Role,
        ClockSkew = TimeSpan.FromMinutes(2),
    };
}

public sealed class TokenService(JwtSettings settings, TimeProvider time)
{
    public (string Token, DateTimeOffset ExpiresAt) Issue(UserEntity user)
    {
        var now = time.GetUtcNow();
        var expires = now + settings.Lifetime;
        var descriptor = new SecurityTokenDescriptor
        {
            Issuer = JwtSettings.Issuer,
            Audience = JwtSettings.Audience,
            Subject = new ClaimsIdentity(
            [
                new Claim(Claims.Sub, user.Id),
                new Claim(Claims.Role, user.Role.ToString()),
                new Claim(Claims.Name, user.Username),
                new Claim(Claims.TokenVersion, user.TokenVersion.ToString(System.Globalization.CultureInfo.InvariantCulture)),
            ]),
            IssuedAt = now.UtcDateTime,
            NotBefore = now.UtcDateTime,
            Expires = expires.UtcDateTime,
            SigningCredentials = new SigningCredentials(settings.Key, SecurityAlgorithms.HmacSha256),
        };
        return (new JsonWebTokenHandler().CreateToken(descriptor), expires);
    }
}

/// <summary>Kiểm tra bổ sung sau khi JWT hợp lệ về chữ ký/hạn: thu hồi token và bắt buộc đổi mật khẩu lần đầu.</summary>
public static class TokenChecks
{
    private const string MustChangeKey = "khkt.mustChangePassword";
    public const string MustChangeMessage = "Bạn cần đổi mật khẩu lần đầu trước khi tiếp tục sử dụng.";

    /// <summary>Các đường dẫn vẫn dùng được khi tài khoản chưa đổi mật khẩu lần đầu.</summary>
    private static readonly (string Method, string Path)[] AllowedBeforeChange =
    [
        (HttpMethods.Post, "/api/auth/login"),
        (HttpMethods.Get, "/api/auth/me"),
        (HttpMethods.Post, "/api/auth/change-password"),
    ];

    public static async Task ValidateAgainstUserAsync(Microsoft.AspNetCore.Authentication.JwtBearer.TokenValidatedContext ctx)
    {
        var id = ctx.Principal?.UserId();
        var db = ctx.HttpContext.RequestServices.GetRequiredService<AppDbContext>();
        var state = id is null
            ? null
            : await db.Users.AsNoTracking().Where(u => u.Id == id)
                .Select(u => new { u.TokenVersion, u.MustChangePassword, u.DisabledAt })
                .FirstOrDefaultAsync(ctx.HttpContext.RequestAborted);
        // Token phát hành trước khi có claim "tv" coi như phiên bản 0 (vẫn bị thu hồi ở lần đổi mật khẩu kế tiếp).
        var claimed = ctx.Principal?.FindFirst(Claims.TokenVersion)?.Value ?? "0";
        if (state is null || state.DisabledAt is not null || claimed != state.TokenVersion.ToString(System.Globalization.CultureInfo.InvariantCulture))
        {
            ctx.Fail("Phiên đăng nhập đã hết hiệu lực.");
            return;
        }
        if (state.MustChangePassword) ctx.HttpContext.Items[MustChangeKey] = true;
    }

    public static async Task MustChangePasswordGate(HttpContext ctx, RequestDelegate next)
    {
        if (ctx.Items.ContainsKey(MustChangeKey) && ctx.User.Identity?.IsAuthenticated == true
            && !AllowedBeforeChange.Any(a => HttpMethods.Equals(a.Method, ctx.Request.Method)
                && ctx.Request.Path.Equals(a.Path, StringComparison.OrdinalIgnoreCase)))
            throw ApiException.Forbidden(MustChangeMessage);
        await next(ctx);
    }
}
