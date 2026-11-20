using Khkt.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Khkt.Api.Audio;

/// <summary>Lưu file ghi âm (bản học sinh đã chọn) trong thư mục cấu hình <c>Audio:Root</c> (volume Docker).</summary>
public sealed class AudioStorage
{
    public const long MaxBytes = 15 * 1024 * 1024;

    public static readonly IReadOnlyDictionary<string, string> ContentTypes = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
    {
        [".m4a"] = "audio/mp4", [".mp4"] = "audio/mp4", [".aac"] = "audio/aac", [".mp3"] = "audio/mpeg",
        [".wav"] = "audio/wav", [".webm"] = "audio/webm", [".ogg"] = "audio/ogg", [".3gp"] = "audio/3gpp", [".caf"] = "audio/x-caf",
    };

    private readonly string root;

    public AudioStorage(IConfiguration config, IHostEnvironment env)
    {
        var configured = config["Audio:Root"];
        root = Path.GetFullPath(string.IsNullOrWhiteSpace(configured) ? Path.Combine(env.ContentRootPath, "data", "audio") : configured);
        Directory.CreateDirectory(root);
    }

    /// <summary>Lưu file, trả về đường dẫn tương đối (yyyyMM/attemptId.ext).</summary>
    public async Task<string> SaveAsync(string attemptId, string extension, Stream content, DateTimeOffset now, CancellationToken ct)
    {
        var safeId = string.Concat(attemptId.Where(c => char.IsAsciiLetterOrDigit(c) || c is '-' or '_'));
        if (safeId.Length == 0) throw ApiException.BadRequest("Mã bài làm không hợp lệ.");
        var relative = Path.Combine(now.ToString("yyyyMM"), safeId + extension.ToLowerInvariant());
        var full = Resolve(relative);
        Directory.CreateDirectory(Path.GetDirectoryName(full)!);
        await using var file = File.Create(full);
        await content.CopyToAsync(file, ct);
        return relative.Replace('\\', '/');
    }

    public Stream OpenRead(string relative) => File.OpenRead(Resolve(relative));

    public bool Exists(string relative) => File.Exists(Resolve(relative));

    public void Delete(string relative)
    {
        var full = Resolve(relative);
        if (File.Exists(full)) File.Delete(full);
    }

    private string Resolve(string relative)
    {
        var full = Path.GetFullPath(Path.Combine(root, relative));
        if (!full.StartsWith(root + Path.DirectorySeparatorChar, StringComparison.Ordinal)) throw new InvalidOperationException("Đường dẫn ghi âm không hợp lệ.");
        return full;
    }
}

/// <summary>Job hằng ngày: xoá ghi âm quá 30 ngày (câu 5.3 đã chốt, việc 1.9).</summary>
public sealed class AudioRetentionService(IServiceScopeFactory scopes, IConfiguration config, TimeProvider time, ILogger<AudioRetentionService> log)
    : BackgroundService
{
    public static readonly TimeSpan Retention = TimeSpan.FromDays(30);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var interval = TimeSpan.FromHours(config.GetValue<double?>("Audio:CleanupIntervalHours") ?? 24);
        using var timer = new PeriodicTimer(interval, time);
        do
        {
            try
            {
                using var scope = scopes.CreateScope();
                var n = await PurgeAsync(scope.ServiceProvider.GetRequiredService<AppDbContext>(),
                    scope.ServiceProvider.GetRequiredService<AudioStorage>(), time.GetUtcNow(), stoppingToken);
                if (n > 0) log.LogInformation("Đã xoá {Count} file ghi âm quá 30 ngày.", n);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                log.LogError(ex, "Xoá ghi âm cũ thất bại.");
            }
        } while (await timer.WaitForNextTickAsync(stoppingToken));
    }

    public static async Task<int> PurgeAsync(AppDbContext db, AudioStorage storage, DateTimeOffset now, CancellationToken ct)
    {
        var cutoff = now - Retention;
        var expired = await db.Attempts.Where(a => a.AudioPath != null && a.AudioSavedAt != null && a.AudioSavedAt < cutoff).ToListAsync(ct);
        foreach (var a in expired)
        {
            storage.Delete(a.AudioPath!);
            a.AudioPath = null;
            a.Answer = a.Answer with { AudioUri = null };
        }
        await db.SaveChangesAsync(ct);
        return expired.Count;
    }
}
