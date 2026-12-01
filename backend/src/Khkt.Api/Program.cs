using System.Text.Json;
using Anthropic;
using Khkt.Api;
using Khkt.Api.Audio;
using Khkt.Api.Auth;
using Khkt.Api.Data;
using Khkt.Api.Domain;
using Khkt.Api.Endpoints;
using Khkt.Api.Grading;
using Khkt.Api.Realtime;
using Khkt.Api.Seed;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);
var config = builder.Configuration;

// ---------------- JSON: camelCase, enum chuỗi, bỏ null (khớp kiểu TS) ----------------
builder.Services.ConfigureHttpJsonOptions(o => JsonDefaults.Apply(o.SerializerOptions));

// ---------------- Database ----------------
var connectionString = config.GetConnectionString("Default");
var useInMemory = string.Equals(config["Database:Provider"], "InMemory", StringComparison.OrdinalIgnoreCase)
    || string.IsNullOrWhiteSpace(connectionString);
var inMemoryName = config["Database:InMemoryName"] ?? "khkt2627";
builder.Services.AddDbContext<AppDbContext>(o =>
{
    if (useInMemory) o.UseInMemoryDatabase(inMemoryName);
    else o.UseNpgsql(connectionString);
});

// ---------------- Xác thực JWT ----------------
var jwt = JwtSettings.FromConfiguration(config, builder.Environment);
builder.Services.AddSingleton(jwt);
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<TokenService>();
builder.Services.AddSingleton<LoginThrottle>();
builder.Services.AddSingleton<IPasswordHasher<UserEntity>, PasswordHasher<UserEntity>>();
builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(o =>
    {
        o.MapInboundClaims = false;
        o.TokenValidationParameters = jwt.ValidationParameters();
        o.Events = new JwtBearerEvents
        {
            // SignalR (WebSocket/SSE) không gửi được header → token qua query access_token.
            OnMessageReceived = ctx =>
            {
                var token = ctx.Request.Query["access_token"];
                if (!string.IsNullOrEmpty(token) && ctx.HttpContext.Request.Path.StartsWithSegments(GradingHub.Path))
                    ctx.Token = token;
                return Task.CompletedTask;
            },
            // Token hợp lệ về chữ ký vẫn phải khớp TokenVersion hiện tại (đổi mật khẩu → token cũ bị từ chối).
            // Đồng thời ghi lại cờ mustChangePassword để MustChangePasswordGate chặn (K13).
            OnTokenValidated = TokenChecks.ValidateAgainstUserAsync,
        };
    });
builder.Services.AddAuthorization();

// ---------------- CORS (web giáo viên, Expo web) ----------------
var corsOrigins = (config["CORS_ORIGINS"] ?? config["Cors:Origins"] ?? "")
    .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
builder.Services.AddCors(o => o.AddDefaultPolicy(p =>
{
    if (corsOrigins.Length > 0) p.WithOrigins(corsOrigins);
    else if (!builder.Environment.IsProduction()) p.SetIsOriginAllowed(_ => true);
    p.AllowAnyHeader().AllowAnyMethod().AllowCredentials();
}));

// ---------------- SignalR ----------------
builder.Services.AddSignalR().AddJsonProtocol(o => JsonDefaults.Apply(o.PayloadSerializerOptions));
builder.Services.AddSingleton<IUserIdProvider, SubUserIdProvider>();
builder.Services.AddSingleton<IGradingNotifier, SignalRGradingNotifier>();

// ---------------- Nghiệp vụ ----------------
builder.Services.AddSingleton<WeekClock>();
builder.Services.AddSingleton<ISkillScorer, WeightedRatioScorer>();
builder.Services.AddSingleton<AudioStorage>();
builder.Services.AddScoped<AccessService>();
builder.Services.AddScoped<AuthService>();
builder.Services.AddScoped<SnapshotService>();
builder.Services.AddScoped<AttemptService>();
builder.Services.AddScoped<ClassService>();
builder.Services.AddScoped<ProposalService>();
builder.Services.AddScoped<WeeklyService>();
builder.Services.AddScoped<PracticeService>();
builder.Services.AddScoped<AccountService>();
builder.Services.AddScoped<QuestionBankService>();
builder.Services.Configure<WeeklyOptions>(config.GetSection("Weekly"));
if (config.GetValue("Weekly:JobEnabled", true)) builder.Services.AddHostedService<WeeklyCloseService>();
builder.Services.AddScoped<ContentSeeder>();
builder.Services.AddScoped<DemoSeeder>();
builder.Services.AddScoped<PrincipalBootstrap>();

// ---------------- Chấm nền (K16) ----------------
builder.Services.Configure<GradingOptions>(config.GetSection("Grading"));
builder.Services.AddSingleton<GradingQueue>();
builder.Services.AddScoped<GradingProcessor>();
builder.Services.AddHostedService<GradingWorker>();
if (config.GetValue("Grading:AudioWaitEnabled", true)) builder.Services.AddHostedService<AudioWaitService>();
if (config.GetValue("Audio:CleanupEnabled", true)) builder.Services.AddHostedService<AudioRetentionService>();

// Mặc định LUÔN dùng bản Fake (không gọi mạng, không tốn tiền), kể cả khi máy có sẵn API key.
// Chỉ dùng dịch vụ thật khi bật rõ ràng Grading:UseRealAi=true (USE_REAL_AI trong compose) VÀ có khoá.
var anthropicKey = config["ANTHROPIC_API_KEY"];
var openAiKey = config["OPENAI_API_KEY"];
var groqKey = config["GROQ_API_KEY"];
var useRealAi = config.GetValue("Grading:UseRealAi", false);
if (useRealAi && !string.IsNullOrWhiteSpace(anthropicKey))
{
    builder.Services.AddSingleton(_ => new AnthropicClient { ApiKey = anthropicKey });
    builder.Services.AddSingleton<IAnswerGrader>(sp => new ClaudeAnswerGrader(
        sp.GetRequiredService<AnthropicClient>(), sp.GetRequiredService<ILogger<ClaudeAnswerGrader>>(), config["Grading:Model"]));
}
else
{
    builder.Services.AddSingleton<IAnswerGrader, FakeAnswerGrader>();
}
// Chuyển giọng nói: Grading:Transcriber = groq | openai. Bỏ trống = Groq nếu có GROQ_API_KEY, không thì OpenAI.
var transcriberChoice = (config["Grading:Transcriber"] ?? "").Trim().ToLowerInvariant();
if (transcriberChoice == "") transcriberChoice = !string.IsNullOrWhiteSpace(groqKey) ? "groq" : "openai";
if (useRealAi && transcriberChoice == "groq" && !string.IsNullOrWhiteSpace(groqKey))
{
    builder.Services.AddHttpClient<ITranscriber, GroqTranscriber>(c =>
    {
        c.BaseAddress = new Uri(GroqTranscriber.BaseUrl);
        c.DefaultRequestHeaders.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", groqKey);
        c.Timeout = TimeSpan.FromSeconds(60);
    });
}
else if (useRealAi && transcriberChoice == "openai" && !string.IsNullOrWhiteSpace(openAiKey))
{
    builder.Services.AddHttpClient<ITranscriber, OpenAiTranscriber>(c =>
    {
        c.BaseAddress = new Uri("https://api.openai.com/");
        c.DefaultRequestHeaders.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", openAiKey);
        c.Timeout = TimeSpan.FromSeconds(60);
    });
}
else
{
    builder.Services.AddSingleton<ITranscriber, FakeTranscriber>();
}

var app = builder.Build();

// ---------------- Khởi tạo DB + seed ----------------
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    var log = scope.ServiceProvider.GetRequiredService<ILogger<Program>>();
    if (db.Database.IsRelational()) await db.Database.MigrateAsync();
    else
    {
        log.LogWarning("Đang dùng DB trong bộ nhớ (thiếu ConnectionStrings:Default). Dữ liệu mất khi tắt server.");
        await db.Database.EnsureCreatedAsync();
    }
    // Thứ tự: nội dung (câu hỏi, bài đầu vào) luôn nạp → dữ liệu demo (chỉ khi bật và DB chưa có user) → BGH từ cấu hình.
    await scope.ServiceProvider.GetRequiredService<ContentSeeder>().EnsureContentAsync();
    if (config.GetValue("Seed:Enabled", false)) await scope.ServiceProvider.GetRequiredService<DemoSeeder>().SeedIfEmptyAsync();
    await scope.ServiceProvider.GetRequiredService<PrincipalBootstrap>().EnsurePrincipalAsync();
    log.LogInformation("Bộ chấm: {Grader}; chuyển giọng nói: {Transcriber}",
        scope.ServiceProvider.GetRequiredService<IAnswerGrader>().Name, scope.ServiceProvider.GetRequiredService<ITranscriber>().Name);
}

// ---------------- Pipeline ----------------
var forwarded = new ForwardedHeadersOptions { ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto };
forwarded.KnownIPNetworks.Clear(); // sau Traefik trong mạng Docker
forwarded.KnownProxies.Clear();
app.UseForwardedHeaders(forwarded);

app.Use(async (ctx, next) =>
{
    try
    {
        await next();
    }
    catch (Exception ex) when (!ctx.Response.HasStarted && ex is ApiException or BadHttpRequestException or JsonException)
    {
        var (status, detail) = ex switch
        {
            ApiException api => (api.Status, api.Message),
            BadHttpRequestException bad => (bad.StatusCode, "Dữ liệu gửi lên không hợp lệ."),
            _ => (StatusCodes.Status400BadRequest, "Dữ liệu gửi lên không hợp lệ."),
        };
        await Results.Problem(detail: detail, statusCode: status).ExecuteAsync(ctx);
    }
});

app.UseCors();
app.UseAuthentication();
app.Use(TokenChecks.MustChangePasswordGate); // K13: chưa đổi mật khẩu lần đầu → 403 (trừ me / change-password)
app.UseAuthorization();

app.MapApi();
app.MapHub<GradingHub>(GradingHub.Path);

app.Run();

public partial class Program;
