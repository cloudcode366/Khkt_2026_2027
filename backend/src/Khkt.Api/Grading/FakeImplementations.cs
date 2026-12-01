using System.Text;
using Khkt.Api.Domain;
using Microsoft.Extensions.Options;

namespace Khkt.Api.Grading;

/// <summary>
/// Bộ chấm GIẢ (không gọi mạng, không tốn tiền) — tự dùng khi thiếu ANTHROPIC_API_KEY.
/// Chép quy tắc của apps/mobile/src/mock/mockGrader.ts: ý chính "có" nếu câu trả lời chứa ≥ 1/3 từ khoá
/// (từ dài ≥ 4 ký tự) của ý đó, "nửa" nếu có ít nhất 1 từ, còn lại "không".
/// </summary>
public sealed class FakeAnswerGrader(IOptions<GradingOptions> options) : IAnswerGrader
{
    public string Name => "fake-v1";

    private static string Normalize(string s) => s.ToLowerInvariant().Normalize(NormalizationForm.FormC);

    public async Task<GraderOutput> GradeAsync(GradingRequest request, CancellationToken ct)
    {
        if (options.Value.FakeDelayMs > 0) await Task.Delay(options.Value.FakeDelayMs, ct);

        var text = Normalize(request.AnswerText);
        var levels = new List<KeyPointLevel>();
        var missing = 0;
        foreach (var kp in request.KeyPoints)
        {
            var cleaned = new string(Normalize(kp).Select(c => "(),.\"".Contains(c) ? ' ' : c).ToArray());
            var words = cleaned.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries).Where(w => w.Length >= 4).ToList();
            var hits = words.Count(w => text.Contains(w, StringComparison.Ordinal));
            if (words.Count > 0 && hits / (double)words.Count >= 1.0 / 3) levels.Add(KeyPointLevel.FULL);
            else if (hits > 0) levels.Add(KeyPointLevel.HALF);
            else { levels.Add(KeyPointLevel.NONE); missing++; }
        }

        var sentences = text.Split(['.', '!', '?'])
            .Count(s => s.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries).Length >= 4);
        double expression = sentences >= 2 ? 1 : sentences == 1 ? 0.5 : 0;
        double focus = levels.Any(l => l != KeyPointLevel.NONE) ? 2 : 0;

        var codes = new List<ErrorCode>();
        if (missing > 0 && request.Skill == SkillCode.NN) codes.Add(ErrorCode.B3);
        if (expression == 0) codes.Add(request.Type == QuestionType.SPEAK ? ErrorCode.C4 : ErrorCode.C2);

        var missingNote = missing > 0
            ? "Thiếu " + string.Join(", ", levels.Select((l, i) => (l, i)).Where(x => x.l == KeyPointLevel.NONE).Select(x => $"ý {x.i + 1}"))
            : "Có đủ các ý chính";
        return new GraderOutput(levels, focus, expression, codes,
            new GradingNotes(missingNote, focus == 2 ? "Trả lời vào câu hỏi" : "Chưa trả lời vào câu hỏi",
                expression == 1 ? "Câu hoàn chỉnh" : expression == 0.5 ? "Câu còn ngắn hoặc rời rạc" : "Chưa thành câu",
                "Chấm thử bằng bộ chấm giả (chưa cấu hình AI)."));
    }
}

/// <summary>
/// Bộ chuyển giọng nói GIẢ — tự dùng khi chưa bật Grading:UseRealAi hoặc thiếu khoá (GROQ_API_KEY / OPENAI_API_KEY).
/// File quá nhỏ (&lt; 1 KB) coi như không nghe được (để thử luồng NEEDS_REVIEW); còn lại trả một câu mẫu cố định.
/// </summary>
public sealed class FakeTranscriber : ITranscriber
{
    public const string SampleText =
        "Dạ, năm 1288 Trần Hưng Đạo cho cắm cọc gỗ dưới sông Bạch Đằng. Khi nước triều rút thì thuyền giặc mắc cọc, quân ta đánh tan giặc ạ.";

    public string Name => "fake-v1";

    public async Task<TranscriptionResult> TranscribeAsync(Stream audio, string fileName, CancellationToken ct)
    {
        var buffer = new byte[1024];
        var total = 0;
        int read;
        while (total < 1024 && (read = await audio.ReadAsync(buffer.AsMemory(total), ct)) > 0) total += read;
        return total < 1024 ? new TranscriptionResult("", 0) : new TranscriptionResult(SampleText, 0.95);
    }
}
