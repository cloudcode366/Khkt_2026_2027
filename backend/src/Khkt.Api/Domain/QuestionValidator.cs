using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace Khkt.Api.Domain;

/// <summary>
/// Kiểm tra cấu trúc câu hỏi — dùng chung cho nạp seed (<c>Seed/questions/*.json</c>) và nhập từ Excel.
/// Quy tắc theo .trellis/tasks/11-22-question-bank-practice/design.md (tương đương research/validate_questions.py).
/// </summary>
public static partial class QuestionValidator
{
    public const int MaxPrompt = 500;
    public const int MaxPassage = 1500;
    public const int MaxHint = 300;
    public const int MaxTopic = 200;

    /// <summary>Mã lỗi được gắn cho đáp án sai MCQ / thứ tự sai ORDER: A1–A4, B1–B4, C1–C4 (không dùng D1, D2, OTHER).</summary>
    public static readonly IReadOnlySet<ErrorCode> ChoiceErrorCodes = new HashSet<ErrorCode>
    {
        ErrorCode.A1, ErrorCode.A2, ErrorCode.A3, ErrorCode.A4,
        ErrorCode.B1, ErrorCode.B2, ErrorCode.B3, ErrorCode.B4,
        ErrorCode.C1, ErrorCode.C2, ErrorCode.C3, ErrorCode.C4,
    };

    [GeneratedRegex("^[a-z0-9-]+$")]
    private static partial Regex IdPattern();

    public static bool IsValidId(string? id) => !string.IsNullOrEmpty(id) && id.Length <= 100 && IdPattern().IsMatch(id);

    /// <param name="requireTopic">Chủ đề là tuỳ chọn (seed.json cũ không có); nội dung theo chủ đề (Seed/questions) và nhập Excel bật cờ này.</param>
    /// <returns>Danh sách lỗi (tiếng Việt), rỗng = hợp lệ.</returns>
    public static List<string> Validate(QuestionDto q, bool requireTopic = false)
    {
        var errs = new List<string>();
        if (!IsValidId(q.Id)) errs.Add("Mã câu chỉ gồm chữ thường không dấu, số và dấu gạch ngang (a-z, 0-9, -).");
        if (!Enum.IsDefined(q.Type)) errs.Add("Loại câu không hợp lệ.");
        if (!Enum.IsDefined(q.Skill)) errs.Add("Kỹ năng không hợp lệ.");
        if (q.Level is < 1 or > 3) errs.Add("Bậc phải là 1, 2 hoặc 3.");
        if (requireTopic && string.IsNullOrWhiteSpace(q.Topic)) errs.Add("Thiếu chủ đề.");
        if ((q.Topic?.Length ?? 0) > MaxTopic) errs.Add($"Chủ đề dài quá {MaxTopic} ký tự.");
        if (string.IsNullOrWhiteSpace(q.Prompt)) errs.Add("Thiếu nội dung câu hỏi.");
        else if (q.Prompt.Length > MaxPrompt) errs.Add($"Câu hỏi dài quá {MaxPrompt} ký tự.");
        if ((q.Passage?.Length ?? 0) > MaxPassage) errs.Add($"Đoạn đọc dài quá {MaxPassage} ký tự.");
        if ((q.Hint?.Length ?? 0) > MaxHint) errs.Add($"Gợi ý dài quá {MaxHint} ký tự.");

        var allowed = ChoiceErrorCodes;
        switch (q.Type)
        {
            case QuestionType.MCQ:
            {
                var opts = q.Options ?? [];
                var ids = opts.Select(o => o.Id).ToList();
                if (opts.Count is < 3 or > 4 || ids.Distinct(StringComparer.Ordinal).Count() != ids.Count)
                    errs.Add("Câu trắc nghiệm cần 3–4 đáp án, mã đáp án khác nhau.");
                if (q.CorrectOptionId is null || !ids.Contains(q.CorrectOptionId, StringComparer.Ordinal))
                    errs.Add("Đáp án đúng không nằm trong các đáp án.");
                foreach (var o in opts)
                {
                    if (string.IsNullOrWhiteSpace(o.Text)) errs.Add($"Đáp án {o.Id} để trống.");
                    if (o.Id == q.CorrectOptionId)
                    {
                        if (o.ErrorCode is not null) errs.Add("Đáp án đúng không được có mã lỗi.");
                    }
                    else if (o.ErrorCode is not { } code || !allowed.Contains(code))
                        errs.Add($"Đáp án sai {o.Id} thiếu mã lỗi hoặc mã lỗi không hợp lệ (dùng {string.Join(", ", ChoiceErrorCodes)}).");
                }
                break;
            }
            case QuestionType.ORDER:
            {
                var items = q.Items ?? [];
                var ids = items.Select(i => i.Id).ToList();
                if (items.Count is < 3 or > 5 || ids.Distinct(StringComparer.Ordinal).Count() != ids.Count)
                    errs.Add("Câu sắp xếp cần 3–5 sự kiện, mã sự kiện khác nhau.");
                foreach (var i in items)
                    if (string.IsNullOrWhiteSpace(i.Text)) errs.Add($"Sự kiện {i.Id} để trống.");
                var order = q.CorrectOrder ?? [];
                if (!order.Order(StringComparer.Ordinal).SequenceEqual(ids.Order(StringComparer.Ordinal), StringComparer.Ordinal))
                    errs.Add("Thứ tự đúng phải gồm đủ và đúng các sự kiện.");
                if (!allowed.Contains(q.OrderErrorCode ?? ErrorCode.B4)) errs.Add("Mã lỗi sắp xếp không hợp lệ.");
                break;
            }
            case QuestionType.WRITE:
            case QuestionType.SPEAK:
            {
                var kp = q.KeyPoints ?? [];
                if (kp.Count is < 1 or > 3 || kp.Any(string.IsNullOrWhiteSpace)) errs.Add("Cần 1–3 ý chính (không để trống).");
                if (string.IsNullOrWhiteSpace(q.SampleAnswer)) errs.Add("Thiếu bài mẫu.");
                break;
            }
        }
        return errs;
    }

    /// <summary>Đọc một phần tử JSON thành câu hỏi; lỗi kiểu dữ liệu (thiếu trường bắt buộc, loại/kỹ năng sai...) trả về <paramref name="error"/>.</summary>
    /// <param name="allowMissingId">Nhập từ Excel: mã câu trống → đọc thành "" (người gọi tự sinh).</param>
    public static QuestionDto? TryParse(JsonElement el, out string? error, bool allowMissingId = false)
    {
        error = null;
        if (el.ValueKind != JsonValueKind.Object)
        {
            error = "Không phải một câu hỏi (cần object JSON).";
            return null;
        }
        try
        {
            if (allowMissingId && (!el.TryGetProperty("id", out var id) || id.ValueKind == JsonValueKind.Null))
            {
                var obj = JsonNode.Parse(el.GetRawText())!.AsObject();
                obj.Remove("id");
                obj["id"] = "";
                return obj.Deserialize<QuestionDto>(JsonDefaults.Options) ?? throw new JsonException();
            }
            return el.Deserialize<QuestionDto>(JsonDefaults.Options) ?? throw new JsonException();
        }
        catch (JsonException)
        {
            error = "Thiếu trường bắt buộc (loại, kỹ năng, bậc, câu hỏi) hoặc giá trị không hợp lệ.";
            return null;
        }
    }

    /// <summary>
    /// Chuẩn hoá câu nhập từ Excel / API: cắt khoảng trắng, bỏ trường không thuộc loại câu, gán mặc định
    /// (đáp án sai MCQ chưa có mã lỗi → A1; ORDER chưa có thứ tự → theo thứ tự sự kiện, mã lỗi → B4).
    /// </summary>
    public static QuestionDto Normalize(QuestionDto q)
    {
        static string? T(string? s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim();
        var baseQ = q with
        {
            Id = q.Id?.Trim() ?? "",
            Topic = T(q.Topic),
            Prompt = q.Prompt?.Trim() ?? "",
            Passage = T(q.Passage),
            Hint = T(q.Hint),
            Options = null, CorrectOptionId = null, Items = null, CorrectOrder = null, OrderErrorCode = null,
            KeyPoints = null, SampleAnswer = null, GraderNote = null,
        };
        return q.Type switch
        {
            QuestionType.MCQ => baseQ with
            {
                CorrectOptionId = T(q.CorrectOptionId),
                Options = q.Options?.Select(o => o with
                {
                    Id = o.Id?.Trim() ?? "",
                    Text = o.Text?.Trim() ?? "",
                    ErrorCode = o.Id?.Trim() == T(q.CorrectOptionId) ? null : o.ErrorCode ?? ErrorCode.A1,
                }).ToList(),
            },
            QuestionType.ORDER => baseQ with
            {
                Items = q.Items?.Select(i => new OptionDto(i.Id?.Trim() ?? "", i.Text?.Trim() ?? "")).ToList(),
                CorrectOrder = q.CorrectOrder is { Count: > 0 } ? q.CorrectOrder.Select(s => s.Trim()).ToList() : q.Items?.Select(i => i.Id?.Trim() ?? "").ToList(),
                OrderErrorCode = q.OrderErrorCode ?? ErrorCode.B4,
            },
            _ => baseQ with
            {
                KeyPoints = q.KeyPoints?.Where(k => !string.IsNullOrWhiteSpace(k)).Select(k => k.Trim()).ToList(),
                SampleAnswer = T(q.SampleAnswer),
                GraderNote = T(q.GraderNote),
            },
        };
    }
}
