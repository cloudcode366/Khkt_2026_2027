using System.Text.Json;
using Khkt.Api.Domain;

namespace Khkt.Api.Seed;

/// <summary>
/// Ngân hàng câu hỏi có sẵn theo chủ đề: mọi file <c>Seed/questions/*.json</c> (mảng câu hỏi dạng Question),
/// đóng gói thành EmbeddedResource (xem Khkt.Api.csproj) nên đi theo dll, không cần copy riêng vào image Docker.
/// </summary>
public static class SeedQuestions
{
    public const string ResourcePrefix = "Khkt.Api.Seed.questions.";

    /// <summary>Một file seed: tên file, các câu đọc được, lỗi (theo câu hoặc cả file).</summary>
    public sealed record SeedQuestionFile(string Name, List<QuestionDto> Questions, List<string> Errors);

    public static IEnumerable<string> ResourceNames() =>
        typeof(SeedQuestions).Assembly.GetManifestResourceNames()
            .Where(n => n.StartsWith(ResourcePrefix, StringComparison.Ordinal) && n.EndsWith(".json", StringComparison.OrdinalIgnoreCase))
            .Order(StringComparer.Ordinal);

    /// <summary>Đọc và kiểm tra mọi file. Câu sai cấu trúc bị loại (ghi vào Errors), không làm hỏng cả file.</summary>
    public static List<SeedQuestionFile> LoadAll()
    {
        var result = new List<SeedQuestionFile>();
        foreach (var name in ResourceNames())
        {
            using var stream = typeof(SeedQuestions).Assembly.GetManifestResourceStream(name)!;
            result.Add(Parse(name[ResourcePrefix.Length..], stream));
        }
        return result;
    }

    public static SeedQuestionFile Parse(string name, Stream stream)
    {
        var questions = new List<QuestionDto>();
        var errors = new List<string>();
        JsonDocument doc;
        try
        {
            doc = JsonDocument.Parse(stream);
        }
        catch (JsonException e)
        {
            return new SeedQuestionFile(name, questions, [$"{name}: JSON không hợp lệ ({e.Message})"]);
        }
        using (doc)
        {
            if (doc.RootElement.ValueKind != JsonValueKind.Array)
                return new SeedQuestionFile(name, questions, [$"{name}: phải là mảng câu hỏi"]);
            var i = 0;
            foreach (var el in doc.RootElement.EnumerateArray())
            {
                i++;
                var q = QuestionValidator.TryParse(el, out var parseError);
                var label = q?.Id ?? (el.ValueKind == JsonValueKind.Object && el.TryGetProperty("id", out var id) ? id.ToString() : $"#{i}");
                List<string> errs = q is null ? [parseError!] : QuestionValidator.Validate(q, requireTopic: true);
                if (errs.Count == 0) questions.Add(q!);
                else errors.AddRange(errs.Select(e => $"{name} {label}: {e}"));
            }
        }
        return new SeedQuestionFile(name, questions, errors);
    }
}
