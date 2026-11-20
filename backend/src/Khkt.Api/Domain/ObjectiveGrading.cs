// Chấm MCQ/ORDER + D1/D2 — chép logic apps/mobile/src/domain/grading.ts.
// Mobile chấm trên máy (offline); server chấm lại cùng quy tắc khi nhận bài để không tin số liệu từ client.
namespace Khkt.Api.Domain;

public static class ObjectiveGrading
{
    /// <summary>K14: tốc độ đọc dùng để tính ngưỡng "trả lời quá vội" (D2).</summary>
    public const double ReadingWordsPerMinute = 300;
    /// <summary>K14: ngưỡng tối thiểu 1 giây.</summary>
    public const double MinRushThresholdMs = 1000;

    public static int WordCount(string text) =>
        text.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries).Length;

    public static string ReadingText(QuestionDto q) =>
        string.Join(' ', new[] { q.Prompt, q.Passage ?? "" }
            .Concat((q.Options ?? []).Select(o => o.Text))
            .Concat((q.Items ?? []).Select(o => o.Text)));

    /// <summary>K14: max(1000, số từ / 300 * 60000) ms.</summary>
    public static double RushThresholdMs(QuestionDto q) =>
        Math.Max(MinRushThresholdMs, WordCount(ReadingText(q)) / ReadingWordsPerMinute * 60000);

    /// <summary>D1: bỏ trống.</summary>
    public static bool IsBlank(QuestionDto q, AttemptAnswer a) => q.Type switch
    {
        QuestionType.MCQ => string.IsNullOrEmpty(a.OptionId),
        QuestionType.ORDER => a.Order is null || a.Order.Count == 0,
        QuestionType.WRITE => string.IsNullOrWhiteSpace(a.Text),
        QuestionType.SPEAK => string.IsNullOrEmpty(a.AudioUri),
        _ => true,
    };

    public sealed record Grade(bool Correct, AttemptResult Result, List<ErrorCode> ErrorCodes);

    public static Grade GradeObjective(QuestionDto q, AttemptAnswer answer, long durationMs)
    {
        if (q.Type is not (QuestionType.MCQ or QuestionType.ORDER))
            throw new ArgumentException($"GradeObjective chỉ dùng cho MCQ/ORDER, nhận {q.Type}");
        if (IsBlank(q, answer)) return new Grade(false, AttemptResult.FAIL, [ErrorCode.D1]);

        bool correct;
        var codes = new List<ErrorCode>();
        if (q.Type == QuestionType.MCQ)
        {
            correct = answer.OptionId == q.CorrectOptionId;
            if (!correct) codes.Add(q.Options?.FirstOrDefault(o => o.Id == answer.OptionId)?.ErrorCode ?? ErrorCode.OTHER);
        }
        else
        {
            var expected = q.CorrectOrder ?? [];
            var given = answer.Order ?? [];
            correct = expected.SequenceEqual(given);
            if (!correct) codes.Add(q.OrderErrorCode ?? ErrorCode.B4);
        }

        if (!correct && durationMs < RushThresholdMs(q)) codes.Add(ErrorCode.D2);
        return new Grade(correct, correct ? AttemptResult.PASS : AttemptResult.FAIL, codes);
    }
}
