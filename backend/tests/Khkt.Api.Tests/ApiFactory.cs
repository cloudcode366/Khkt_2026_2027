using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Khkt.Api.Domain;
using Khkt.Api.Endpoints;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace Khkt.Api.Tests;

/// <summary>Server test: DB trong bộ nhớ (riêng mỗi factory), seed demo, bộ chấm Fake không trễ, không gọi mạng ngoài.</summary>
public sealed class ApiFactory : WebApplicationFactory<Program>
{
    public string AudioRoot { get; } = Path.Combine(Path.GetTempPath(), "khkt2627-tests", Guid.NewGuid().ToString("N"));

    /// <summary>
    /// Mặc định bỏ cờ mustChangePassword của mọi tài khoản seed sau khi khởi động, để các test nghiệp vụ không phải
    /// đổi mật khẩu trước. Test về K13 đặt false để giữ nguyên dữ liệu seed.
    /// </summary>
    public bool ClearMustChangePassword { get; init; } = true;

    /// <summary>Đồng hồ thay cho TimeProvider.System (ví dụ để tua thời gian hết khoá đăng nhập).</summary>
    public TimeProvider? Time { get; init; }

    /// <summary>Cấu hình thêm/ghi đè (ví dụ Auth:IpLoginsPerMinute).</summary>
    public Dictionary<string, string?> Settings { get; init; } = [];

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.UseSetting("Database:Provider", "InMemory");
        builder.UseSetting("Database:InMemoryName", Guid.NewGuid().ToString("N"));
        builder.UseSetting("ConnectionStrings:Default", "");
        builder.UseSetting("Seed:Enabled", "true");
        builder.UseSetting("Grading:UseRealAi", "false");
        builder.UseSetting("Grading:FakeDelayMs", "0");
        builder.UseSetting("Grading:RetryDelayMs", "50");
        builder.UseSetting("Audio:Root", AudioRoot);
        builder.UseSetting("Audio:CleanupEnabled", "false");
        builder.UseSetting("Demo:CurrentWeek", "2026-11-16");
        builder.UseSetting("JWT_SIGNING_KEY", "test-signing-key-test-signing-key-0123456789");
        builder.UseSetting("ANTHROPIC_API_KEY", "");
        builder.UseSetting("OPENAI_API_KEY", "");
        builder.UseSetting("GROQ_API_KEY", "");
        builder.UseSetting("Auth:IpLoginsPerMinute", "1000");
        builder.UseSetting("Weekly:JobEnabled", "false"); // test gọi WeeklyService trực tiếp
        foreach (var (k, v) in Settings) builder.UseSetting(k, v);
        if (Time is not null) builder.ConfigureServices(s => s.AddSingleton(Time));
    }

    protected override IHost CreateHost(IHostBuilder builder)
    {
        var host = base.CreateHost(builder);
        if (ClearMustChangePassword)
        {
            using var scope = host.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<Khkt.Api.Data.AppDbContext>();
            foreach (var u in db.Users) u.MustChangePassword = false;
            db.SaveChanges();
        }
        return host;
    }

    /// <summary>File "m4a" giả đúng magic bytes (hộp ftyp ở byte 4–7), dài <paramref name="size"/> byte.</summary>
    public static byte[] FakeM4a(int size)
    {
        var bytes = new byte[Math.Max(size, 12)];
        new byte[] { 0, 0, 0, 0x18, (byte)'f', (byte)'t', (byte)'y', (byte)'p', (byte)'M', (byte)'4', (byte)'A', (byte)' ' }.CopyTo(bytes, 0);
        return size < 12 ? bytes[..size] : bytes;
    }

    public static readonly JsonSerializerOptions Json = JsonDefaults.Options;

    public async Task<(HttpClient Client, AuthResponse Auth)> LoginAsync(string username, string password = "123456")
    {
        var client = CreateClient();
        var res = await client.PostAsJsonAsync("/api/auth/login", new { username, password }, Json);
        res.EnsureSuccessStatusCode();
        var auth = (await res.Content.ReadFromJsonAsync<AuthResponse>(Json))!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.Token);
        return (client, auth);
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        try { if (Directory.Exists(AudioRoot)) Directory.Delete(AudioRoot, true); } catch (IOException) { }
    }
}
