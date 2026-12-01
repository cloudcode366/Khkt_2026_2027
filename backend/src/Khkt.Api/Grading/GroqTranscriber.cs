using System.Net;
using System.Net.Http.Headers;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Options;

namespace Khkt.Api.Grading;

/// <summary>
/// Chuyển giọng nói thành chữ bằng Groq Whisper (mặc định <c>whisper-large-v3-turbo</c>), API tương thích OpenAI.
/// Chỉ gửi file âm thanh, không gửi thông tin học sinh.
/// <para>
/// Groq không có logprobs theo token như OpenAI, nên độ tin cậy lấy từ <c>verbose_json</c>:
/// trung bình <c>avg_logprob</c> của các đoạn (trọng số theo độ dài đoạn) rồi <c>exp</c> → thang 0–1.
/// exp(−0,5) ≈ 0,61, khớp gợi ý của Groq "avg_logprob từ −0,5 trở xuống là đáng nghi" và ngưỡng K8 mặc định 0,6.
/// </para>
/// <para>
/// Whisper hay "bịa chữ" khi gặp im lặng/tiếng ồn (vd. câu kết video YouTube tiếng Việt). Đoạn bị bỏ khi:
/// <c>no_speech_prob</c> cao và <c>avg_logprob</c> thấp (heuristic chuẩn của Whisper), hoặc khớp danh sách câu bịa hay gặp.
/// Bỏ hết đoạn → văn bản rỗng → pipeline chuyển giáo viên nghe lại (K8).
/// </para>
/// </summary>
public sealed class GroqTranscriber(HttpClient http, ILogger<GroqTranscriber> log, IOptions<GradingOptions> options) : ITranscriber
{
    public const string DefaultModel = "whisper-large-v3-turbo";
    public const string BaseUrl = "https://api.groq.com/openai/";

    /// <summary>Đoạn coi là im lặng: no_speech_prob vượt ngưỡng này VÀ avg_logprob dưới <see cref="SilenceLogprob"/>.</summary>
    internal const double NoSpeechThreshold = 0.6;
    internal const double SilenceLogprob = -1.0;
    /// <summary>Đoạn có no_speech_prob rất cao thì bỏ luôn, bất kể avg_logprob.</summary>
    internal const double NoSpeechHard = 0.9;
    /// <summary>compression_ratio vượt ngưỡng này = lặp từ / bịa → hạ độ tin cậy xuống dưới ngưỡng K8.</summary>
    internal const double MaxCompressionRatio = 2.4;
    internal const double RepetitionConfidenceCap = 0.5;

    /// <summary>Số lần gọi trong một lượt khi gặp 429 / 5xx (pipeline còn thử lại thêm ở tầng ngoài).</summary>
    internal const int MaxAttempts = 3;
    internal static readonly TimeSpan MaxRetryAfter = TimeSpan.FromSeconds(30);
    /// <summary>Cho test đặt 0 để không phải chờ thật.</summary>
    internal TimeSpan BaseBackoff { get; init; } = TimeSpan.FromSeconds(2);

    /// <summary>Câu Whisper hay bịa ra với audio tiếng Việt im lặng (so sánh không phân biệt hoa thường).</summary>
    internal static readonly string[] HallucinationMarkers =
    [
        "subscribe",
        "đăng ký kênh",
        "đăng kí kênh",
        "ghiền mì gõ",
        "cảm ơn các bạn đã theo dõi",
        "cảm ơn các bạn đã xem",
        "hẹn gặp lại các bạn trong những video tiếp theo",
        "hẹn gặp lại các bạn trong video tiếp theo",
        "like và share",
        "bấm chuông",
        "vietsub",
        "phụ đề",
    ];

    private readonly string _model = string.IsNullOrWhiteSpace(options.Value.TranscribeModel) ? DefaultModel : options.Value.TranscribeModel.Trim();

    public string Name => $"groq:{_model}";

    public async Task<TranscriptionResult> TranscribeAsync(Stream audio, string fileName, CancellationToken ct)
    {
        // Đọc hết vào bộ nhớ để gửi lại được khi thử lại (câu trả lời vài chục giây, Groq giới hạn 25 MB).
        using var buffer = new MemoryStream();
        await audio.CopyToAsync(buffer, ct);
        var bytes = buffer.ToArray();

        for (var attempt = 1; ; attempt++)
        {
            using var form = BuildForm(bytes, fileName);
            using var response = await http.PostAsync("v1/audio/transcriptions", form, ct);
            var body = await response.Content.ReadAsStringAsync(ct);
            if (response.IsSuccessStatusCode)
            {
                var parsed = JsonSerializer.Deserialize<VerboseResponse>(body) ?? new VerboseResponse();
                var result = Interpret(parsed);
                log.LogInformation("Đã chuyển giọng nói qua Groq ({Chars} ký tự, tin cậy {Confidence}, bỏ {Dropped} đoạn).",
                    result.Result.Text.Length, result.Result.Confidence, result.DroppedSegments);
                return result.Result;
            }

            var status = (int)response.StatusCode;
            var retryable = response.StatusCode == HttpStatusCode.TooManyRequests || status >= 500;
            if (!retryable || attempt >= MaxAttempts)
                throw new HttpRequestException($"Groq transcribe lỗi {status}: {Truncate(body)}", null, response.StatusCode);

            var delay = RetryDelay(response, attempt);
            log.LogWarning("Groq transcribe lỗi {Status} (lần {Attempt}), thử lại sau {Delay}.", status, attempt, delay);
            await Task.Delay(delay, ct);
        }
    }

    private MultipartFormDataContent BuildForm(byte[] bytes, string fileName)
    {
        var form = new MultipartFormDataContent();
        var file = new ByteArrayContent(bytes);
        file.Headers.ContentType = new MediaTypeHeaderValue("application/octet-stream");
        form.Add(file, "file", fileName);
        form.Add(new StringContent(_model), "model");
        form.Add(new StringContent("vi"), "language");
        form.Add(new StringContent("verbose_json"), "response_format");
        form.Add(new StringContent("0"), "temperature");
        // Gợi ý ngữ cảnh (≤ 224 token, cùng ngôn ngữ với audio). Không chứa thông tin học sinh.
        form.Add(new StringContent(OpenAiTranscriber.ContextPrompt), "prompt");
        return form;
    }

    private TimeSpan RetryDelay(HttpResponseMessage response, int attempt)
    {
        var ra = response.Headers.RetryAfter;
        TimeSpan? fromHeader = ra?.Delta ?? (ra?.Date is { } d ? d - DateTimeOffset.UtcNow : null);
        var delay = fromHeader is { } h && h > TimeSpan.Zero ? h : BaseBackoff * attempt;
        return delay > MaxRetryAfter ? MaxRetryAfter : delay;
    }

    internal sealed record Interpretation(TranscriptionResult Result, int DroppedSegments);

    /// <summary>Lọc đoạn im lặng / bịa và tính độ tin cậy 0–1 từ verbose_json.</summary>
    internal static Interpretation Interpret(VerboseResponse r)
    {
        if (r.Segments is not { Count: > 0 } segments)
        {
            // Không có đoạn (hoặc API trả json thường): vẫn lọc câu bịa, không biết độ tin cậy.
            var text = (r.Text ?? "").Trim();
            return IsHallucination(text) ? new(new TranscriptionResult("", 0), 1) : new(new TranscriptionResult(text, null), 0);
        }

        var kept = segments.Where(s => !IsSilence(s) && !IsHallucination(s.Text)).ToList();
        var dropped = segments.Count - kept.Count;
        if (kept.Count == 0) return new(new TranscriptionResult("", 0), dropped);

        var joined = string.Join(" ", kept.Select(s => (s.Text ?? "").Trim()).Where(t => t.Length > 0));
        double weightSum = 0, logprobSum = 0;
        foreach (var s in kept)
        {
            var w = Math.Max(s.End - s.Start, 0.1); // đoạn thiếu thời gian vẫn có trọng số nhỏ
            weightSum += w;
            logprobSum += w * s.AvgLogprob;
        }
        var confidence = Math.Clamp(Math.Exp(logprobSum / weightSum), 0, 1);
        if (kept.Any(s => s.CompressionRatio > MaxCompressionRatio)) confidence = Math.Min(confidence, RepetitionConfidenceCap);
        return new(new TranscriptionResult(joined, Math.Round(confidence, 4)), dropped);
    }

    internal static bool IsSilence(Segment s) =>
        s.NoSpeechProb >= NoSpeechHard || (s.NoSpeechProb > NoSpeechThreshold && s.AvgLogprob < SilenceLogprob);

    internal static bool IsHallucination(string? text)
    {
        if (string.IsNullOrWhiteSpace(text)) return false;
        var t = text.ToLowerInvariant();
        return HallucinationMarkers.Any(m => t.Contains(m, StringComparison.Ordinal));
    }

    private static string Truncate(string s) => s.Length <= 300 ? s : s[..300];

    internal sealed class VerboseResponse
    {
        [JsonPropertyName("text")] public string? Text { get; set; }
        [JsonPropertyName("segments")] public List<Segment>? Segments { get; set; }
    }

    internal sealed class Segment
    {
        [JsonPropertyName("start")] public double Start { get; set; }
        [JsonPropertyName("end")] public double End { get; set; }
        [JsonPropertyName("text")] public string? Text { get; set; }
        [JsonPropertyName("avg_logprob")] public double AvgLogprob { get; set; }
        [JsonPropertyName("compression_ratio")] public double CompressionRatio { get; set; }
        [JsonPropertyName("no_speech_prob")] public double NoSpeechProb { get; set; }
    }
}
