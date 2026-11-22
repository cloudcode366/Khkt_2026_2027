using System.Net;

namespace Khkt.Api.Auth;

/// <summary>
/// Chặn dò mật khẩu ở <c>POST /api/auth/login</c> (giữ trong bộ nhớ — chỉ chạy 1 instance).
/// - Theo tài khoản: sai <c>Auth:MaxFailedLogins</c> (5) lần liên tiếp → khoá <c>Auth:LockoutMinutes</c> (5) phút.
///   Đăng nhập đúng thì đặt lại bộ đếm. Đếm theo tên đăng nhập đã chuẩn hoá kể cả khi tài khoản không tồn tại,
///   để phản hồi không lộ việc tài khoản có hay không.
/// - Theo IP: tối đa <c>Auth:IpLoginsPerMinute</c> (60) lần thử mỗi phút. Rộng vì cả lớp dùng chung IP mạng trường.
/// </summary>
public sealed class LoginThrottle(TimeProvider time, IConfiguration config)
{
    public const string LockedMessage = "Sai mật khẩu nhiều lần. Em thử lại sau {0} phút nhé.";
    public const string IpLimitedMessage = "Có quá nhiều lượt đăng nhập từ mạng này. Em đợi một phút rồi thử lại nhé.";

    /// <summary>Bộ đếm sai bị quên nếu không có lần sai mới trong khoảng này (tránh giữ mãi trong bộ nhớ).</summary>
    private static readonly TimeSpan FailureMemory = TimeSpan.FromHours(1);
    private static readonly TimeSpan IpWindow = TimeSpan.FromMinutes(1);
    private const int PruneThreshold = 10_000;

    private readonly int maxFailures = Math.Max(1, config.GetValue("Auth:MaxFailedLogins", 5));
    private readonly TimeSpan lockout = TimeSpan.FromMinutes(Math.Max(0.1, config.GetValue("Auth:LockoutMinutes", 5.0)));
    private readonly int ipLimit = Math.Max(1, config.GetValue("Auth:IpLoginsPerMinute", 60));

    private readonly Lock gate = new();
    private readonly Dictionary<string, AccountState> accounts = new(StringComparer.Ordinal);
    private readonly Dictionary<string, IpState> ips = new(StringComparer.Ordinal);

    private sealed class AccountState
    {
        public int Failures;
        public DateTimeOffset LastFailure;
        public DateTimeOffset? LockedUntil;
    }

    private sealed class IpState
    {
        public DateTimeOffset WindowStart;
        public int Count;
    }

    private string LockedText => string.Format(LockedMessage, Math.Max(1, (int)Math.Ceiling(lockout.TotalMinutes)));

    /// <summary>Tính một lượt thử từ IP này; vượt giới hạn → 429.</summary>
    public void CountIpAttempt(string ip)
    {
        var now = time.GetUtcNow();
        lock (gate)
        {
            PruneIfLarge(now);
            if (!ips.TryGetValue(ip, out var s) || now - s.WindowStart >= IpWindow)
            {
                ips[ip] = new IpState { WindowStart = now, Count = 1 };
                return;
            }
            s.Count++;
            if (s.Count > ipLimit) throw ApiException.TooManyRequests(IpLimitedMessage);
        }
    }

    /// <summary>Tài khoản đang bị khoá → 429 (kể cả khi lần này nhập đúng mật khẩu).</summary>
    public void EnsureNotLocked(string username)
    {
        var now = time.GetUtcNow();
        lock (gate)
        {
            if (!accounts.TryGetValue(username, out var s) || s.LockedUntil is null) return;
            if (now < s.LockedUntil) throw ApiException.TooManyRequests(LockedText);
            accounts.Remove(username); // hết hạn khoá → bắt đầu đếm lại từ 0
        }
    }

    /// <summary>Ghi một lần sai. Lần sai thứ <c>MaxFailedLogins</c> khoá tài khoản và trả luôn 429.</summary>
    public void RecordFailure(string username)
    {
        var now = time.GetUtcNow();
        lock (gate)
        {
            PruneIfLarge(now);
            if (!accounts.TryGetValue(username, out var s) || now - s.LastFailure > FailureMemory)
                accounts[username] = s = new AccountState();
            s.Failures++;
            s.LastFailure = now;
            if (s.Failures < maxFailures) return;
            s.LockedUntil = now + lockout;
        }
        throw ApiException.TooManyRequests(LockedText);
    }

    public void RecordSuccess(string username)
    {
        lock (gate) accounts.Remove(username);
    }

    /// <summary>Mở khoá tài khoản (cấp lại mật khẩu): xoá bộ đếm sai và thời hạn khoá.</summary>
    public void Unlock(string username) => RecordSuccess(username);

    private void PruneIfLarge(DateTimeOffset now)
    {
        if (accounts.Count > PruneThreshold)
        {
            foreach (var (k, s) in accounts.ToList())
                if ((s.LockedUntil is null || s.LockedUntil <= now) && now - s.LastFailure > lockout) accounts.Remove(k);
        }
        if (ips.Count > PruneThreshold)
        {
            foreach (var (k, s) in ips.ToList())
                if (now - s.WindowStart >= IpWindow) ips.Remove(k);
        }
    }

    /// <summary>
    /// IP thật của client. Sau Cloudflare: header <c>CF-Connecting-IP</c>; nếu không có thì
    /// <c>RemoteIpAddress</c> (đã qua ForwardedHeaders của Traefik).
    /// </summary>
    public static string ClientIp(HttpContext ctx)
    {
        var cf = ctx.Request.Headers["CF-Connecting-IP"].ToString().Trim();
        if (IPAddress.TryParse(cf, out var ip)) return ip.ToString();
        return ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown";
    }
}
