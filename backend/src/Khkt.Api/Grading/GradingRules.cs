using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Khkt.Api.Domain;

namespace Khkt.Api.Grading;

public sealed record GradingOutcome(RubricScore? Rubric, AttemptResult? Result, List<ErrorCode> ErrorCodes, GradingStatus Status, GradingNotes Notes);

public static partial class GradingRules
{
    /// <summary>
    /// Chuyển kết quả thô của bộ chấm thành điểm chính thức:
    /// nội dung = 7 chia đều theo ý chính (đủ / nửa / 0), tổng làm tròn 0,5.
    /// Bộ chấm trả sai thang (thiếu/thừa ý, focus/expression ngoài giá trị) → NEEDS_REVIEW, không gán điểm.
    /// </summary>
    /// <summary>
    /// Mã lỗi AI không được gán: D1/D2 do server gán, C1 (chép nguyên văn bài đọc) do giáo viên gán tay ở màn sửa điểm.
    /// </summary>
    public static readonly IReadOnlySet<string> TeacherOnlyCodes = new HashSet<string>
    {
        nameof(ErrorCode.C1), nameof(ErrorCode.D1), nameof(ErrorCode.D2),
    };

    public static GradingOutcome Evaluate(GraderOutput output, int keyPointCount)
    {
        var codes = output.ErrorCodes.Distinct().Where(c => !TeacherOnlyCodes.Contains(c.ToString())).ToList();
        var problems = new List<string>();
        if (keyPointCount > 0 && output.KeyPoints.Count != keyPointCount)
            problems.Add($"AI chấm {output.KeyPoints.Count} ý, đề có {keyPointCount} ý");
        var content = Rubric.ContentScore(output.KeyPoints.Take(Math.Max(keyPointCount, 0)).ToList());
        if (!Rubric.IsOnScale(content, output.Focus, output.Expression))
            problems.Add($"điểm ngoài thang (trọng tâm {output.Focus}, diễn đạt {output.Expression})");

        if (problems.Count > 0)
        {
            var summary = "Kết quả AI không hợp lệ: " + string.Join("; ", problems) + ". Cần giáo viên chấm.";
            return new GradingOutcome(null, null, codes, GradingStatus.NEEDS_REVIEW, output.Notes with { Summary = summary });
        }

        // Luật cứng: không có ý chính nào và không trả lời vào câu hỏi (chép lại đề, chỉ có lời nhờ...) → không có gì để chấm diễn đạt.
        var expression = output.Expression;
        var notes = output.Notes;
        if (expression > 0 && output.Focus == 0 && output.KeyPoints.Count > 0 && output.KeyPoints.All(k => k == KeyPointLevel.NONE))
        {
            expression = 0;
            notes = notes with { Expression = "Chưa có câu trả lời cho câu hỏi nên chưa tính điểm diễn đạt." };
        }

        var rubric = Rubric.Build(content, output.Focus, expression);
        return new GradingOutcome(rubric, Rubric.ResultFromTotal(rubric.Total), codes, GradingStatus.GRADED, notes);
    }

    /// <summary>K6: hash (bộ chấm + câu hỏi + câu trả lời đã chuẩn hoá) để chấm lại cùng bài ra cùng điểm.</summary>
    public static string CacheKey(string graderName, QuestionDto q, string answerText)
    {
        var payload = JsonSerializer.Serialize(new
        {
            v = 1,
            grader = graderName,
            q.Id, q.Type, q.Skill, q.Prompt, q.Passage, q.KeyPoints, q.SampleAnswer, q.GraderNote,
            answer = NormalizeAnswer(answerText),
        }, JsonDefaults.Options);
        return Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(payload)));
    }

    public static string NormalizeAnswer(string text) =>
        Whitespace().Replace(text.Normalize(NormalizationForm.FormC).Trim(), " ");

    [GeneratedRegex(@"\s+")]
    private static partial Regex Whitespace();
}
