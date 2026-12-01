using System.Net.Http.Headers;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Khkt.Api.Grading;

/// <summary>
/// Chuyển giọng nói thành chữ bằng OpenAI <c>gpt-4o-mini-transcribe</c> (HTTP), ngôn ngữ tiếng Việt.
/// Chỉ gửi file âm thanh, không gửi thông tin học sinh. Độ tin cậy ước lượng từ logprobs (nếu API trả về).
/// </summary>
public sealed class OpenAiTranscriber(HttpClient http, ILogger<OpenAiTranscriber> log) : ITranscriber
{
    public const string Model = "gpt-4o-mini-transcribe";
    public const string HttpClientName = "openai";

    /// <summary>Gợi ý ngữ cảnh để nhận đúng tên riêng (không chứa thông tin học sinh). Dùng chung với Groq.</summary>
    public const string ContextPrompt = "Học sinh lớp 7 trả lời câu hỏi Lịch sử về nhà Trần, Trần Hưng Đạo, sông Bạch Đằng, quân Mông–Nguyên.";

    public string Name => $"openai:{Model}";

    public async Task<TranscriptionResult> TranscribeAsync(Stream audio, string fileName, CancellationToken ct)
    {
        using var form = new MultipartFormDataContent();
        var file = new StreamContent(audio);
        file.Headers.ContentType = new MediaTypeHeaderValue("application/octet-stream");
        form.Add(file, "file", fileName);
        form.Add(new StringContent(Model), "model");
        form.Add(new StringContent("vi"), "language");
        form.Add(new StringContent("json"), "response_format");
        form.Add(new StringContent("logprobs"), "include[]");
        form.Add(new StringContent(ContextPrompt), "prompt");

        using var response = await http.PostAsync("v1/audio/transcriptions", form, ct);
        var body = await response.Content.ReadAsStringAsync(ct);
        if (!response.IsSuccessStatusCode)
            throw new HttpRequestException($"OpenAI transcribe lỗi {(int)response.StatusCode}: {Truncate(body)}");

        var parsed = JsonSerializer.Deserialize<Response>(body) ?? new Response();
        double? confidence = null;
        if (parsed.Logprobs is { Count: > 0 } lp)
        {
            // Trung bình xác suất token = exp(trung bình logprob).
            confidence = Math.Exp(lp.Average(x => x.Logprob));
        }
        log.LogInformation("Đã chuyển giọng nói ({Chars} ký tự, tin cậy {Confidence}).", parsed.Text?.Length ?? 0, confidence);
        return new TranscriptionResult(parsed.Text ?? "", confidence);
    }

    private static string Truncate(string s) => s.Length <= 300 ? s : s[..300];

    private sealed class Response
    {
        [JsonPropertyName("text")] public string? Text { get; set; }
        [JsonPropertyName("logprobs")] public List<LogProb>? Logprobs { get; set; }
    }

    private sealed class LogProb
    {
        [JsonPropertyName("logprob")] public double Logprob { get; set; }
    }
}
