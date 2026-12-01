using System.Net;
using System.Text;
using Khkt.Api.Grading;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace Khkt.Api.Tests;

public class GroqTranscriberTests
{
    private static GroqTranscriber.Segment Seg(string text, double logprob, double noSpeech = 0.01, double ratio = 1.5, double start = 0, double end = 5) =>
        new() { Text = text, AvgLogprob = logprob, NoSpeechProb = noSpeech, CompressionRatio = ratio, Start = start, End = end };

    private static GroqTranscriber.VerboseResponse Resp(params GroqTranscriber.Segment[] segs) =>
        new() { Text = string.Concat(segs.Select(s => s.Text)), Segments = [.. segs] };

    [Fact]
    public void Confidence_is_exp_of_duration_weighted_avg_logprob()
    {
        var r = GroqTranscriber.Interpret(Resp(
            Seg(" Năm 1288 Trần Hưng Đạo", -0.1, start: 0, end: 3),
            Seg(" cắm cọc ở sông Bạch Đằng.", -0.4, start: 3, end: 6))).Result;
        Assert.Equal("Năm 1288 Trần Hưng Đạo cắm cọc ở sông Bạch Đằng.", r.Text);
        Assert.Equal(Math.Round(Math.Exp(-0.25), 4), r.Confidence);
    }

    [Fact]
    public void Low_logprob_falls_below_default_K8_threshold()
    {
        var r = GroqTranscriber.Interpret(Resp(Seg(" ừm không biết ạ", -0.7))).Result;
        Assert.True(r.Confidence < new GradingOptions().MinTranscriptConfidence);
    }

    [Fact]
    public void Silence_and_hallucination_segments_are_dropped()
    {
        var i = GroqTranscriber.Interpret(Resp(
            Seg(" Quân ta đánh tan giặc.", -0.2),
            Seg(" Hãy subscribe cho kênh Ghiền Mì Gõ để không bỏ lỡ những video hấp dẫn", -0.3),
            Seg(" Cảm ơn.", -1.5, noSpeech: 0.8)));
        Assert.Equal("Quân ta đánh tan giặc.", i.Result.Text);
        Assert.Equal(2, i.DroppedSegments);
    }

    [Fact]
    public void All_silence_returns_empty_text_so_pipeline_sends_to_teacher()
    {
        var r = GroqTranscriber.Interpret(Resp(Seg(" Hẹn gặp lại các bạn trong những video tiếp theo.", -0.2, noSpeech: 0.95))).Result;
        Assert.Equal("", r.Text);
        Assert.Equal(0, r.Confidence);
    }

    [Fact]
    public void Repetition_caps_confidence_below_threshold()
    {
        var r = GroqTranscriber.Interpret(Resp(Seg(" Bạch Đằng Bạch Đằng Bạch Đằng Bạch Đằng", -0.05, ratio: 3.1))).Result;
        Assert.Equal(GroqTranscriber.RepetitionConfidenceCap, r.Confidence);
    }

    [Fact]
    public void No_segments_falls_back_to_text_with_unknown_confidence()
    {
        var r = GroqTranscriber.Interpret(new GroqTranscriber.VerboseResponse { Text = " Trần Hưng Đạo " }).Result;
        Assert.Equal("Trần Hưng Đạo", r.Text);
        Assert.Null(r.Confidence);
    }

    private const string OkBody = """{"text":" Trần Hưng Đạo thắng","segments":[{"start":0,"end":2,"text":" Trần Hưng Đạo thắng","avg_logprob":-0.1,"compression_ratio":1.2,"no_speech_prob":0.01}]}""";

    private static (GroqTranscriber, StubHandler) Create(params HttpResponseMessage[] responses)
    {
        var handler = new StubHandler(responses);
        var http = new HttpClient(handler) { BaseAddress = new Uri(GroqTranscriber.BaseUrl) };
        var t = new GroqTranscriber(http, NullLogger<GroqTranscriber>.Instance, Options.Create(new GradingOptions())) { BaseBackoff = TimeSpan.Zero };
        return (t, handler);
    }

    private static HttpResponseMessage Json(HttpStatusCode code, string body) => new(code) { Content = new StringContent(body, Encoding.UTF8, "application/json") };

    [Fact]
    public async Task Sends_verbose_json_request_and_parses_response()
    {
        var (t, handler) = Create(Json(HttpStatusCode.OK, OkBody));
        var r = await t.TranscribeAsync(new MemoryStream(new byte[2048]), "a.m4a", default);
        Assert.Equal("Trần Hưng Đạo thắng", r.Text);
        Assert.Equal("groq:whisper-large-v3-turbo", t.Name);
        var req = Assert.Single(handler.Requests);
        Assert.Equal("https://api.groq.com/openai/v1/audio/transcriptions", req.Uri);
        Assert.Contains("verbose_json", req.Body);
        Assert.Contains("whisper-large-v3-turbo", req.Body);
        Assert.Contains("name=language", req.Body);
    }

    [Fact]
    public async Task Retries_on_429_then_succeeds_resending_the_audio()
    {
        var limited = Json(HttpStatusCode.TooManyRequests, """{"error":{"message":"rate limit","type":"rate_limit"}}""");
        limited.Headers.RetryAfter = new System.Net.Http.Headers.RetryConditionHeaderValue(TimeSpan.Zero);
        var (t, handler) = Create(limited, Json(HttpStatusCode.OK, OkBody));
        var r = await t.TranscribeAsync(new MemoryStream(new byte[2048]), "a.m4a", default);
        Assert.Equal("Trần Hưng Đạo thắng", r.Text);
        Assert.Equal(2, handler.Requests.Count);
        Assert.Equal(handler.Requests[0].Body.Length, handler.Requests[1].Body.Length);
    }

    [Fact]
    public async Task Does_not_retry_on_401_and_gives_up_after_max_attempts_on_5xx()
    {
        var (t1, h1) = Create(Json(HttpStatusCode.Unauthorized, "{}"));
        await Assert.ThrowsAsync<HttpRequestException>(() => t1.TranscribeAsync(new MemoryStream(new byte[10]), "a.m4a", default));
        Assert.Single(h1.Requests);

        var (t2, h2) = Create(Json(HttpStatusCode.BadGateway, "{}"), Json(HttpStatusCode.ServiceUnavailable, "{}"), Json(HttpStatusCode.InternalServerError, "{}"));
        await Assert.ThrowsAsync<HttpRequestException>(() => t2.TranscribeAsync(new MemoryStream(new byte[10]), "a.m4a", default));
        Assert.Equal(GroqTranscriber.MaxAttempts, h2.Requests.Count);
    }

    private sealed class StubHandler(HttpResponseMessage[] responses) : HttpMessageHandler
    {
        public List<(string Uri, string Body)> Requests { get; } = [];

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            var body = request.Content is null ? "" : await request.Content.ReadAsStringAsync(ct);
            Requests.Add((request.RequestUri!.ToString(), body));
            return responses[Requests.Count - 1];
        }
    }
}
