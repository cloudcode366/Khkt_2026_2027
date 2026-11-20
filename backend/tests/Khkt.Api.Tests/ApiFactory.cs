using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Khkt.Api.Domain;
using Khkt.Api.Endpoints;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Khkt.Api.Tests;

/// <summary>Server test: DB trong bộ nhớ (riêng mỗi factory), seed demo, bộ chấm Fake không trễ, không gọi mạng ngoài.</summary>
public sealed class ApiFactory : WebApplicationFactory<Program>
{
    public string AudioRoot { get; } = Path.Combine(Path.GetTempPath(), "khkt2627-tests", Guid.NewGuid().ToString("N"));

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
