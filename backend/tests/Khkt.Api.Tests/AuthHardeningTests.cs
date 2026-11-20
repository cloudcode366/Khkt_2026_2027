using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Khkt.Api.Audio;
using Khkt.Api.Auth;
using Khkt.Api.Data;
using Khkt.Api.Endpoints;
using Khkt.Api.Realtime;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Khkt.Api.Tests;

/// <summary>Đồng hồ = giờ thật + độ lệch tua được (timer vẫn chạy theo giờ thật).</summary>
public sealed class ShiftableTime : TimeProvider
{
    public TimeSpan Offset { get; set; }
    public override DateTimeOffset GetUtcNow() => System.GetUtcNow() + Offset;
}

internal static class Problem
{
    public static async Task<string?> DetailAsync(HttpResponseMessage res)
    {
        var body = await res.Content.ReadFromJsonAsync<JsonElement>();
        return body.TryGetProperty("detail", out var d) ? d.GetString() : null;
    }

    public static Task<HttpResponseMessage> Login(HttpClient c, string username, string password) =>
        c.PostAsJsonAsync("/api/auth/login", new { username, password });
}

/// <summary>Mục 1: giới hạn đăng nhập sai theo tài khoản và theo IP.</summary>
public class LoginThrottleTests
{
    [Fact]
    public async Task FiveWrongPasswords_LockAccountFiveMinutes_ThenUnlock()
    {
        var time = new ShiftableTime();
        using var factory = new ApiFactory { Time = time };
        var client = factory.CreateClient();

        for (var i = 0; i < 4; i++)
            Assert.Equal(HttpStatusCode.Unauthorized, (await Problem.Login(client, "gv.lan", "sai")).StatusCode);
        var fifth = await Problem.Login(client, "gv.lan", "sai");
        Assert.Equal(HttpStatusCode.TooManyRequests, fifth.StatusCode);
        Assert.Equal("Sai mật khẩu nhiều lần. Em thử lại sau 5 phút nhé.", await Problem.DetailAsync(fifth));

        // Đang khoá: mật khẩu đúng cũng bị chặn. Tài khoản khác không bị ảnh hưởng.
        Assert.Equal(HttpStatusCode.TooManyRequests, (await Problem.Login(client, "gv.lan", "123456")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Problem.Login(client, "bgh.hung", "123456")).StatusCode);

        time.Offset = TimeSpan.FromMinutes(4);
        Assert.Equal(HttpStatusCode.TooManyRequests, (await Problem.Login(client, "gv.lan", "123456")).StatusCode);
        time.Offset = TimeSpan.FromMinutes(5) + TimeSpan.FromSeconds(1);
        Assert.Equal(HttpStatusCode.OK, (await Problem.Login(client, "GV.LAN ", "123456")).StatusCode);
    }

    [Fact]
    public async Task CorrectLogin_ResetsCounter()
    {
        using var factory = new ApiFactory();
        var client = factory.CreateClient();
        for (var i = 0; i < 4; i++) await Problem.Login(client, "gv.lan", "sai");
        Assert.Equal(HttpStatusCode.OK, (await Problem.Login(client, "gv.lan", "123456")).StatusCode);
        for (var i = 0; i < 4; i++)
            Assert.Equal(HttpStatusCode.Unauthorized, (await Problem.Login(client, "gv.lan", "sai")).StatusCode);
    }

    [Fact]
    public async Task UnknownAccount_BehavesLikeExistingOne()
    {
        using var factory = new ApiFactory();
        var client = factory.CreateClient();
        for (var i = 0; i < 4; i++)
        {
            var res = await Problem.Login(client, "khong.ton.tai", "sai");
            Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
            Assert.Equal("Tên đăng nhập hoặc mật khẩu chưa đúng.", await Problem.DetailAsync(res));
        }
        Assert.Equal(HttpStatusCode.TooManyRequests, (await Problem.Login(client, "khong.ton.tai", "sai")).StatusCode);
    }

    [Fact]
    public async Task IpLimit_UsesCloudflareClientIp()
    {
        using var factory = new ApiFactory { Settings = { ["Auth:IpLoginsPerMinute"] = "3" } };
        var schoolA = factory.CreateClient();
        schoolA.DefaultRequestHeaders.Add("CF-Connecting-IP", "203.0.113.7");
        var schoolB = factory.CreateClient();
        schoolB.DefaultRequestHeaders.Add("CF-Connecting-IP", "198.51.100.9");

        Assert.Equal(HttpStatusCode.OK, (await Problem.Login(schoolA, "gv.lan", "123456")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Problem.Login(schoolA, "an.150313", "sai")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Problem.Login(schoolA, "bgh.hung", "123456")).StatusCode);
        var limited = await Problem.Login(schoolA, "binh.220713", "123456");
        Assert.Equal(HttpStatusCode.TooManyRequests, limited.StatusCode);
        Assert.Contains("quá nhiều lượt đăng nhập", await Problem.DetailAsync(limited));

        Assert.Equal(HttpStatusCode.OK, (await Problem.Login(schoolB, "binh.220713", "123456")).StatusCode);
    }

    [Fact]
    public void ClientIp_PrefersCloudflareHeader_IgnoresGarbage()
    {
        var ctx = new Microsoft.AspNetCore.Http.DefaultHttpContext();
        ctx.Connection.RemoteIpAddress = IPAddress.Parse("10.0.0.5");
        Assert.Equal("10.0.0.5", LoginThrottle.ClientIp(ctx));
        ctx.Request.Headers["CF-Connecting-IP"] = "khong-phai-ip";
        Assert.Equal("10.0.0.5", LoginThrottle.ClientIp(ctx));
        ctx.Request.Headers["CF-Connecting-IP"] = "203.0.113.7";
        Assert.Equal("203.0.113.7", LoginThrottle.ClientIp(ctx));
    }
}

/// <summary>Mục 2 + 3: bắt buộc đổi mật khẩu lần đầu ở server, thu hồi token khi đổi mật khẩu.</summary>
public class MustChangePasswordAndRevocationTests
{
    [Fact]
    public async Task MustChangePassword_BlocksEverythingExceptMeAndChangePassword()
    {
        using var factory = new ApiFactory { ClearMustChangePassword = false };
        var (student, auth) = await factory.LoginAsync("an.150313");
        Assert.True(auth.User.MustChangePassword);

        Assert.Equal(HttpStatusCode.OK, (await student.GetAsync("/api/auth/me")).StatusCode);
        foreach (var path in new[] { "/api/assessments/placement", "/api/students/hs-an/snapshots/latest", "/api/users/hs-an" })
        {
            var res = await student.GetAsync(path);
            Assert.Equal(HttpStatusCode.Forbidden, res.StatusCode);
            Assert.Equal(TokenChecks.MustChangeMessage, await Problem.DetailAsync(res));
        }
        var post = await student.PostAsJsonAsync("/api/attempts/batch", new { attempts = Array.Empty<object>() });
        Assert.Equal(HttpStatusCode.Forbidden, post.StatusCode);

        // Hub SignalR cũng bị chặn.
        await using (var hub = Connect(factory, auth.Token))
            await Assert.ThrowsAnyAsync<HttpRequestException>(() => hub.StartAsync());

        var changed = await student.PostAsJsonAsync("/api/auth/change-password", new { oldPassword = "123456", newPassword = "matkhau-moi" });
        changed.EnsureSuccessStatusCode();
        var fresh = (await changed.Content.ReadFromJsonAsync<AuthResponse>(ApiFactory.Json))!;
        Assert.False(fresh.User.MustChangePassword);

        // Token cũ hết hiệu lực; token mới dùng được ngay (cả REST và hub).
        Assert.Equal(HttpStatusCode.Unauthorized, (await student.GetAsync("/api/auth/me")).StatusCode);
        student.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", fresh.Token);
        Assert.Equal(HttpStatusCode.OK, (await student.GetAsync("/api/assessments/placement")).StatusCode);
        await using (var hub = Connect(factory, fresh.Token))
            await hub.StartAsync();

        // Giáo viên không có cờ thì không bị chặn.
        var (teacher, _) = await factory.LoginAsync("gv.lan");
        Assert.Equal(HttpStatusCode.OK, (await teacher.GetAsync("/api/classes")).StatusCode);
    }

    [Fact]
    public async Task ChangePassword_RevokesAllOldTokens()
    {
        using var factory = new ApiFactory();
        var (laptop, _) = await factory.LoginAsync("gv.lan");
        var (phone, _) = await factory.LoginAsync("gv.lan");
        Assert.Equal(HttpStatusCode.OK, (await phone.GetAsync("/api/classes")).StatusCode);

        var res = await laptop.PostAsJsonAsync("/api/auth/change-password", new { oldPassword = "123456", newPassword = "matkhau-gv" });
        res.EnsureSuccessStatusCode();
        var fresh = (await res.Content.ReadFromJsonAsync<AuthResponse>(ApiFactory.Json))!;

        Assert.Equal(HttpStatusCode.Unauthorized, (await phone.GetAsync("/api/classes")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await laptop.GetAsync("/api/classes")).StatusCode);
        laptop.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", fresh.Token);
        Assert.Equal(HttpStatusCode.OK, (await laptop.GetAsync("/api/classes")).StatusCode);

        // Đổi tiếp lần nữa bằng token mới vẫn được, token vừa cấp lại bị thu hồi.
        var again = await laptop.PostAsJsonAsync("/api/auth/change-password", new { oldPassword = "matkhau-gv", newPassword = "matkhau-gv-2" });
        again.EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Unauthorized, (await laptop.GetAsync("/api/classes")).StatusCode);
    }

    private static HubConnection Connect(ApiFactory factory, string token) => new HubConnectionBuilder()
        .WithUrl(new Uri(factory.Server.BaseAddress, GradingHub.Path.TrimStart('/')), o =>
        {
            o.HttpMessageHandlerFactory = _ => factory.Server.CreateHandler();
            o.AccessTokenProvider = () => Task.FromResult<string?>(token);
            o.Transports = HttpTransportType.LongPolling;
        })
        .Build();
}

/// <summary>Mục 4 + 5: giới hạn độ dài dữ liệu, kiểm magic bytes file ghi âm.</summary>
public class InputLimitTests : IDisposable
{
    private readonly ApiFactory factory = new();
    public void Dispose() => factory.Dispose();

    private static object Attempt(string id, string questionId, object answer) => new
    {
        id, studentId = "hs-hoa", questionId, answer,
        startedAt = "2026-11-17T09:00:00+07:00",
        submittedAt = "2026-11-17T09:00:30+07:00",
        durationMs = 30_000,
        errorCodes = Array.Empty<string>(),
        gradingStatus = "LOCAL",
        synced = false,
    };

    [Fact]
    public async Task LongWrittenAnswer_IsTruncated_NotRejected()
    {
        var (student, _) = await factory.LoginAsync("hoa.040513");
        var text = new string('a', 4999) + "😀" + new string('b', 1000); // emoji nằm ở vị trí cắt
        var res = await student.PostAsJsonAsync("/api/attempts", Attempt("hoa-long-1", "write-1", new { text }));
        res.EnsureSuccessStatusCode();

        using var scope = factory.Services.CreateScope();
        var saved = await scope.ServiceProvider.GetRequiredService<AppDbContext>().Attempts.AsNoTracking().FirstAsync(a => a.Id == "hoa-long-1");
        Assert.Equal(4999, saved.Answer.Text!.Length); // không cắt đôi cặp surrogate
        Assert.True(saved.Answer.Text.Length <= AttemptService.MaxAnswerTextLength);
    }

    [Fact]
    public async Task TeacherInputs_TooLong_400()
    {
        var (teacher, _) = await factory.LoginAsync("gv.lan");
        var longText = new string('x', ProposalService.MaxTextLength + 1);

        var edited = await teacher.PostAsJsonAsync("/api/proposals/prop-3/decision", new { decision = "EDITED", editedBody = longText });
        Assert.Equal(HttpStatusCode.BadRequest, edited.StatusCode);
        Assert.Contains("quá dài", await Problem.DetailAsync(edited));

        var rejected = await teacher.PostAsJsonAsync("/api/proposals/prop-3/decision", new { decision = "REJECTED", rejectReason = longText });
        Assert.Equal(HttpStatusCode.BadRequest, rejected.StatusCode);

        var reason = await teacher.PutAsJsonAsync("/api/students/hs-an/status-override",
            new { color = "RED", reason = new string('x', ClassService.MaxReasonLength + 1) });
        Assert.Equal(HttpStatusCode.BadRequest, reason.StatusCode);
        Assert.Contains("quá dài", await Problem.DetailAsync(reason));

        // Đúng giới hạn thì vẫn nhận.
        var ok = await teacher.PostAsJsonAsync("/api/proposals/prop-3/decision",
            new { decision = "EDITED", editedBody = new string('x', ProposalService.MaxTextLength) });
        ok.EnsureSuccessStatusCode();
    }

    [Fact]
    public async Task AudioUpload_ChecksMagicBytes()
    {
        var (student, _) = await factory.LoginAsync("hoa.040513");
        (await student.PostAsJsonAsync("/api/attempts", Attempt("hoa-mb-1", "speak-1", new { audioUri = "file:///local/a.m4a" }))).EnsureSuccessStatusCode();

        // Đuôi .m4a nhưng nội dung là HTML → 400.
        var html = Encoding.UTF8.GetBytes("<html><script>alert(1)</script></html>" + new string(' ', 2000));
        var bad = await Upload(student, "hoa-mb-1", html, "answer.m4a");
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);
        Assert.Equal("File gửi lên không phải ghi âm hợp lệ.", await Problem.DetailAsync(bad));

        // File WAV thật nhưng đặt tên .m4a → nhận, lưu theo định dạng thật.
        var wav = new byte[4096];
        Encoding.ASCII.GetBytes("RIFF").CopyTo(wav, 0);
        Encoding.ASCII.GetBytes("WAVE").CopyTo(wav, 8);
        var ok = await Upload(student, "hoa-mb-1", wav, "answer.m4a");
        ok.EnsureSuccessStatusCode();
        using var scope = factory.Services.CreateScope();
        var saved = await scope.ServiceProvider.GetRequiredService<AppDbContext>().Attempts.AsNoTracking().FirstAsync(a => a.Id == "hoa-mb-1");
        Assert.EndsWith(".wav", saved.AudioPath);
    }

    private static async Task<HttpResponseMessage> Upload(HttpClient client, string attemptId, byte[] bytes, string name)
    {
        using var form = new MultipartFormDataContent { { new ByteArrayContent(bytes), "file", name } };
        return await client.PostAsync($"/api/attempts/{attemptId}/audio", form);
    }

    [Theory]
    [InlineData(".m4a", new byte[] { 0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x4D, 0x34, 0x41, 0x20 }, ".m4a")]
    [InlineData(".3gp", new byte[] { 0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x33, 0x67, 0x70, 0x34 }, ".3gp")]
    [InlineData(".mp3", new byte[] { 0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0, 0, 0 }, ".mp3")]
    [InlineData(".mp3", new byte[] { 0xFF, 0xFB, 0x90, 0x64, 0, 0, 0, 0, 0, 0, 0, 0 }, ".mp3")]
    [InlineData(".aac", new byte[] { 0xFF, 0xF1, 0x50, 0x80, 0, 0, 0, 0, 0, 0, 0, 0 }, ".aac")]
    [InlineData(".wav", new byte[] { 0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45 }, ".wav")]
    [InlineData(".webm", new byte[] { 0x1A, 0x45, 0xDF, 0xA3, 0, 0, 0, 0, 0, 0, 0, 0 }, ".webm")]
    [InlineData(".ogg", new byte[] { 0x4F, 0x67, 0x67, 0x53, 0, 0, 0, 0, 0, 0, 0, 0 }, ".ogg")]
    [InlineData(".caf", new byte[] { 0x63, 0x61, 0x66, 0x66, 0, 1, 0, 0, 0, 0, 0, 0 }, ".caf")]
    [InlineData(".mp3", new byte[] { 0x4F, 0x67, 0x67, 0x53, 0, 0, 0, 0, 0, 0, 0, 0 }, ".ogg")]
    [InlineData(".m4a", new byte[] { 0x7F, 0x45, 0x4C, 0x46, 2, 1, 1, 0, 0, 0, 0, 0 }, null)] // ELF
    [InlineData(".wav", new byte[] { 0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x41, 0x56, 0x49, 0x20 }, null)] // RIFF AVI
    [InlineData(".m4a", new byte[] { 0, 0 }, null)]
    public void AudioSignature_Resolve(string ext, byte[] header, string? expected) =>
        Assert.Equal(expected, AudioSignature.ResolveExtension(ext, header));
}
