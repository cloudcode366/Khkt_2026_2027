// Tiêu chí chấm câu viết / câu nói — docs/de-xuat-tieu-chi-cham.md (đã chốt 16/11/2026).
// Chép đúng logic apps/web/src/domain/rubric.ts.
namespace Khkt.Api.Domain;

public enum KeyPointLevel { FULL, HALF, NONE }

public sealed class RubricValidationException(string message) : Exception(message);

public static class Rubric
{
    public const double MaxContent = 7;
    public const double MaxFocus = 2;
    public const double MaxExpression = 1;
    public static readonly double[] FocusValues = [0, 1, 2];
    public static readonly double[] ExpressionValues = [0, 0.5, 1];
    /// <summary>Từ 8 đạt · 5–7,5 đạt một phần · dưới 5 chưa đạt.</summary>
    public const double PassFrom = 8;
    public const double PartialFrom = 5;

    /// <summary>JS Math.round(x) = floor(x + 0,5); dùng cùng công thức để server và web ra cùng số.</summary>
    public static double JsRound(double x) => Math.Floor(x + 0.5);

    public static double Round1(double x) => JsRound(x * 10) / 10;

    /// <summary>Làm tròn đến 0,5 gần nhất (6,67 → 6,5; 1,17 → 1). Giống Math.round của JS cho số dương.</summary>
    public static double RoundToHalf(double x) => JsRound(Round1(x) * 2) / 2;

    /// <summary>7 điểm chia đều cho các ý chính; mỗi ý đủ / nửa / 0. Giữ 1 chữ số thập phân.</summary>
    public static double ContentScore(IReadOnlyList<KeyPointLevel> levels)
    {
        if (levels.Count == 0) return 0;
        var per = MaxContent / levels.Count;
        var sum = levels.Sum(l => l switch { KeyPointLevel.FULL => per, KeyPointLevel.HALF => per / 2, _ => 0 });
        return Round1(sum);
    }

    public static double ClampContent(double x) => double.IsFinite(x) ? Round1(Math.Clamp(x, 0, MaxContent)) : 0;

    public static AttemptResult ResultFromTotal(double total) =>
        total >= PassFrom ? AttemptResult.PASS : total >= PartialFrom ? AttemptResult.PARTIAL : AttemptResult.FAIL;

    /// <summary>
    /// Tạo RubricScore hợp lệ: content ≤ 7 (kẹp), focus ∈ {0,1,2}, expression ∈ {0,0.5,1}, total làm tròn 0,5.
    /// Ném <see cref="RubricValidationException"/> nếu focus/expression ngoài giá trị cho phép (như buildRubric của web).
    /// </summary>
    public static RubricScore Build(double content, double focus, double expression)
    {
        if (!FocusValues.Contains(focus)) throw new RubricValidationException($"focus không hợp lệ: {focus}");
        if (!ExpressionValues.Contains(expression)) throw new RubricValidationException($"expression không hợp lệ: {expression}");
        var c = ClampContent(content);
        return new RubricScore(c, focus, expression, RoundToHalf(c + focus + expression));
    }

    /// <summary>Kiểm tra chặt (không kẹp) cho kết quả AI: sai thang thì trả false để đánh dấu NEEDS_REVIEW.</summary>
    public static bool IsOnScale(double content, double focus, double expression) =>
        double.IsFinite(content) && content >= 0 && content <= MaxContent
        && FocusValues.Contains(focus) && ExpressionValues.Contains(expression);
}
