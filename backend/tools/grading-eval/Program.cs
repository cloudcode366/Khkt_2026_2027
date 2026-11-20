// K6: đánh giá bộ chấm AI trên bài mẫu — độ ổn định (chấm lại cùng bài) và độ lệch so với mức kỳ vọng / điểm giáo viên.
// Dùng ĐÚNG ClaudeAnswerGrader / FakeAnswerGrader + GradingRules của server, KHÔNG dùng DB và KHÔNG dùng cache.
// Mặc định chạy bộ chấm Fake; chỉ gọi API thật khi có cả ANTHROPIC_API_KEY và cờ --real.
using System.Diagnostics;
using System.Globalization;
using System.Text;
using System.Text.Json;
using Anthropic;
using Khkt.Api.Domain;
using Khkt.Api.Grading;
using Khkt.Api.Seed;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

Console.OutputEncoding = Encoding.UTF8;
var inv = CultureInfo.InvariantCulture;

// ---------------- Tham số ----------------
string samplesPath = Path.Combine(AppContext.BaseDirectory, "samples.json");
string outPath = "k6.csv";
var runs = 2;
var real = false;
string? model = null;
var priceIn = 0.10;  // USD / 1M token vào
var priceOut = 0.50; // USD / 1M token ra
for (var i = 0; i < args.Length; i++)
{
    string Next() => i + 1 < args.Length ? args[++i] : throw new ArgumentException($"Thiếu giá trị cho {args[i]}");
    switch (args[i])
    {
        case "--samples": samplesPath = Next(); break;
        case "--out": outPath = Next(); break;
        case "--runs": runs = int.Parse(Next(), inv); break;
        case "--real": real = true; break;
        case "--model": model = Next(); break;
        case "--price-in": priceIn = double.Parse(Next(), inv); break;
        case "--price-out": priceOut = double.Parse(Next(), inv); break;
        case "-h" or "--help":
            Console.WriteLine("grading-eval [--samples samples.json] [--runs 2] [--out k6.csv] [--real] [--model claude-haiku-5-5] [--price-in 0.10] [--price-out 0.50]");
            return 0;
        default:
            Console.Error.WriteLine($"Tham số không hợp lệ: {args[i]} (xem --help)");
            return 2;
    }
}
if (runs < 1) { Console.Error.WriteLine("--runs phải >= 1"); return 2; }

using var loggerFactory = LoggerFactory.Create(b => b.AddSimpleConsole(o => o.SingleLine = true).SetMinimumLevel(LogLevel.Warning));

var apiKey = Environment.GetEnvironmentVariable("ANTHROPIC_API_KEY")?.Trim().Trim('"', '\'');
IAnswerGrader grader;
if (real && !string.IsNullOrWhiteSpace(apiKey))
{
    grader = new ClaudeAnswerGrader(new AnthropicClient { ApiKey = apiKey }, loggerFactory.CreateLogger<ClaudeAnswerGrader>(), model);
}
else
{
    if (real) Console.Error.WriteLine("Có --real nhưng thiếu ANTHROPIC_API_KEY → dùng bộ chấm Fake.");
    grader = new FakeAnswerGrader(Options.Create(new GradingOptions { FakeDelayMs = 0 }));
}
Console.WriteLine($"Bộ chấm: {grader.Name} · số lần chấm mỗi bài: {runs}");

// ---------------- Dữ liệu ----------------
var questions = LoadSeedQuestions();
var sampleFile = JsonSerializer.Deserialize<SampleFile>(File.ReadAllText(samplesPath), JsonDefaults.Options)
    ?? throw new InvalidOperationException("samples.json rỗng.");

var rows = new List<SampleRow>();
foreach (var s in sampleFile.Samples)
{
    if (!questions.TryGetValue(s.QuestionId, out var q))
        throw new InvalidOperationException($"{s.Id}: không có câu hỏi {s.QuestionId} trong seed.json.");
    if (q.Type is not (QuestionType.WRITE or QuestionType.SPEAK))
        throw new InvalidOperationException($"{s.Id}: câu {q.Id} không phải câu viết/nói.");

    // Dựng GradingRequest giống hệt GradingProcessor (không có thông tin học sinh).
    var request = new GradingRequest(q.Type, q.Skill, q.Prompt, q.Passage, q.KeyPoints ?? [], q.SampleAnswer, q.GraderNote, s.Answer);
    var row = new SampleRow(s, q, []);
    for (var r = 0; r < runs; r++)
    {
        var result = await GradeOnceAsync(grader, request);
        row.Runs.Add(result);
        Console.WriteLine($"  {s.Id} lần {r + 1}: {Describe(result)}");
    }
    rows.Add(row);
}

// ---------------- CSV ----------------
var dir = Path.GetDirectoryName(Path.GetFullPath(outPath));
if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);
await File.WriteAllTextAsync(outPath, BuildCsv(rows, runs), new UTF8Encoding(encoderShouldEmitUTF8Identifier: true));

// ---------------- Tóm tắt ----------------
var summary = BuildSummary(rows, runs, grader.Name, priceIn, priceOut);
Console.WriteLine();
Console.WriteLine(summary);
var summaryPath = Path.ChangeExtension(outPath, ".summary.txt");
await File.WriteAllTextAsync(summaryPath, summary, new UTF8Encoding(true));
Console.WriteLine($"Đã ghi: {Path.GetFullPath(outPath)}");
Console.WriteLine($"Đã ghi: {Path.GetFullPath(summaryPath)}");
return 0;

// =====================================================================

static Dictionary<string, QuestionDto> LoadSeedQuestions()
{
    using var stream = typeof(DemoSeeder).Assembly.GetManifestResourceStream("Khkt.Api.Seed.seed.json")
        ?? throw new InvalidOperationException("Không tìm thấy seed.json (EmbeddedResource của Khkt.Api).");
    var seed = JsonSerializer.Deserialize<SeedQuestions>(stream, JsonDefaults.Options)!;
    return seed.Questions.ToDictionary(q => q.Id);
}

static async Task<RunResult> GradeOnceAsync(IAnswerGrader grader, GradingRequest request)
{
    // Thử lại khi lỗi mạng/API giống pipeline (3 lần), nhưng KHÔNG đọc/ghi cache.
    const int maxTries = 3;
    for (var attempt = 1; ; attempt++)
    {
        var sw = Stopwatch.StartNew();
        try
        {
            var raw = await grader.GradeAsync(request, CancellationToken.None);
            sw.Stop();
            var outcome = GradingRules.Evaluate(raw, request.KeyPoints.Count);
            return new RunResult(outcome, raw, sw.ElapsedMilliseconds, raw.Usage, null);
        }
        catch (Exception ex) when (attempt < maxTries)
        {
            Console.Error.WriteLine($"    lỗi lần thử {attempt}: {ex.Message} → thử lại sau 5 giây");
            await Task.Delay(5000);
        }
        catch (Exception ex)
        {
            sw.Stop();
            return new RunResult(null, null, sw.ElapsedMilliseconds, null, ex.Message);
        }
    }
}

static string Describe(RunResult r) => r.Error is not null
    ? $"LỖI ({r.Error})"
    : r.Outcome!.Rubric is { } rb
        ? $"{rb.Total.ToString(CultureInfo.InvariantCulture)} ({r.Outcome.Result}) {r.Outcome.Status} · {r.ElapsedMs} ms"
        : $"{r.Outcome.Status} · {r.ElapsedMs} ms";

static string Num(double? v) => v?.ToString("0.##", CultureInfo.InvariantCulture) ?? "";

static string Status(RunResult r) => r.Error is not null ? "ERROR" : r.Outcome!.Status.ToString();

/// <summary>Dấu vân tay của một lần chấm để so giữa các lần: trạng thái + mức từng ý + trọng tâm + diễn đạt + mã lỗi.</summary>
static string Fingerprint(RunResult r) => r.Error is not null
    ? "ERROR"
    : $"{r.Outcome!.Status}|{string.Join(",", r.Raw!.KeyPoints)}|{Num(r.Raw.Focus)}|{Num(r.Raw.Expression)}|{string.Join(",", r.Outcome.ErrorCodes.Order())}";

static string ScoreKey(RunResult r) => r.Error is not null ? "ERROR" : $"{r.Outcome!.Status}|{Num(r.Outcome.Rubric?.Total)}";

static bool ScoreDiffers(SampleRow row) => row.Runs.Select(ScoreKey).Distinct().Count() > 1;
static bool DetailDiffers(SampleRow row) => row.Runs.Select(Fingerprint).Distinct().Count() > 1;

static double? MaxTotalSpread(SampleRow row)
{
    var totals = row.Runs.Select(r => r.Outcome?.Rubric?.Total).Where(t => t is not null).Select(t => t!.Value).ToList();
    return totals.Count == 0 ? null : totals.Max() - totals.Min();
}

/// <summary>Lệch kỳ vọng nếu có ít nhất một lần chấm ra kết quả (đạt / đạt một phần / chưa đạt) khác mức kỳ vọng, hoặc không chấm được.</summary>
static bool ExpectationDiffers(SampleRow row) =>
    row.Runs.Any(r => r.Outcome?.Result is not { } res || res != row.Sample.ExpectedResult);

static string BuildCsv(List<SampleRow> rows, int runs)
{
    var header = new List<string> { "Mã bài", "Mã câu hỏi", "Câu hỏi", "Câu trả lời", "Loại bài", "Kỳ vọng: tổng", "Kỳ vọng: kết quả" };
    for (var i = 1; i <= runs; i++)
    {
        header.AddRange([
            $"L{i} Nội dung", $"L{i} Trọng tâm", $"L{i} Diễn đạt", $"L{i} Tổng", $"L{i} Kết quả", $"L{i} Mức ý chính",
            $"L{i} Trạng thái", $"L{i} Mã lỗi", $"L{i} Lý do", $"L{i} Thời gian (ms)", $"L{i} Token vào", $"L{i} Token ra",
        ]);
    }
    header.AddRange(["Lệch điểm giữa các lần", "Lệch chi tiết giữa các lần", "Chênh tổng lớn nhất", "Lệch kỳ vọng", "Chênh L1 so với kỳ vọng", "Điểm GV", "Ghi chú GV"]);

    var sb = new StringBuilder();
    sb.Append(string.Join(",", header.Select(Csv))).Append("\r\n");
    foreach (var row in rows)
    {
        var cells = new List<string>
        {
            row.Sample.Id, row.Question.Id, row.Question.Prompt, row.Sample.Answer, row.Sample.Category,
            Num(row.Sample.ExpectedTotal), row.Sample.ExpectedResult.ToString(),
        };
        foreach (var r in row.Runs)
        {
            var o = r.Outcome;
            var notes = o?.Notes;
            var reasons = r.Error is not null
                ? $"Lỗi: {r.Error}"
                : string.Join(" | ", new[]
                {
                    notes?.Content is { } c ? $"Nội dung: {c}" : null,
                    notes?.Focus is { } f ? $"Trọng tâm: {f}" : null,
                    notes?.Expression is { } e ? $"Diễn đạt: {e}" : null,
                    notes?.Summary,
                }.Where(x => !string.IsNullOrWhiteSpace(x)));
            cells.AddRange([
                Num(o?.Rubric?.Content), Num(o?.Rubric?.Focus), Num(o?.Rubric?.Expression), Num(o?.Rubric?.Total),
                o?.Result?.ToString() ?? "",
                r.Raw is null ? "" : string.Join(",", r.Raw.KeyPoints),
                Status(r),
                o is null ? "" : string.Join(",", o.ErrorCodes),
                reasons,
                r.ElapsedMs.ToString(CultureInfo.InvariantCulture),
                r.Usage?.InputTokens.ToString(CultureInfo.InvariantCulture) ?? "",
                r.Usage?.OutputTokens.ToString(CultureInfo.InvariantCulture) ?? "",
            ]);
        }
        var firstTotal = row.Runs[0].Outcome?.Rubric?.Total;
        cells.AddRange([
            ScoreDiffers(row) ? "Có" : "Không",
            DetailDiffers(row) ? "Có" : "Không",
            Num(MaxTotalSpread(row)),
            ExpectationDiffers(row) ? "Có" : "Không",
            firstTotal is null ? "" : Num(firstTotal - row.Sample.ExpectedTotal),
            "", "",
        ]);
        sb.Append(string.Join(",", cells.Select(Csv))).Append("\r\n");
    }
    return sb.ToString();
}

static string Csv(string? v)
{
    v ??= "";
    return "\"" + v.Replace("\"", "\"\"") + "\"";
}

static string BuildSummary(List<SampleRow> rows, int runs, string graderName, double priceIn, double priceOut)
{
    var all = rows.SelectMany(r => r.Runs).ToList();
    long tokIn = all.Sum(r => r.Usage?.InputTokens ?? 0);
    long tokOut = all.Sum(r => r.Usage?.OutputTokens ?? 0);
    var cost = tokIn / 1_000_000.0 * priceIn + tokOut / 1_000_000.0 * priceOut;
    var firstRuns = rows.Select(r => r.Runs[0]).Where(r => r.Outcome?.Rubric is not null).ToList();
    var mae = rows.Where(r => r.Runs[0].Outcome?.Rubric is not null)
        .Select(r => Math.Abs(r.Runs[0].Outcome!.Rubric!.Total - r.Sample.ExpectedTotal)).DefaultIfEmpty(0).Average();
    var times = all.Select(r => r.ElapsedMs).Order().ToList();

    var sb = new StringBuilder();
    sb.AppendLine($"=== Tóm tắt K6 ({DateTime.Now:yyyy-MM-dd HH:mm}) ===");
    sb.AppendLine($"Bộ chấm: {graderName}");
    sb.AppendLine($"Số bài: {rows.Count} · số lần chấm mỗi bài: {runs} · tổng lượt chấm: {all.Count}");
    sb.AppendLine($"Trạng thái: GRADED {all.Count(r => r.Outcome?.Status == GradingStatus.GRADED)} · NEEDS_REVIEW {all.Count(r => r.Outcome?.Status == GradingStatus.NEEDS_REVIEW)} · ERROR {all.Count(r => r.Error is not null)}");
    if (runs > 1)
    {
        var scoreDiff = rows.Where(ScoreDiffers).Select(r => r.Sample.Id).ToList();
        var detailDiff = rows.Where(DetailDiffers).Select(r => r.Sample.Id).ToList();
        sb.AppendLine($"Độ ổn định: {scoreDiff.Count}/{rows.Count} bài lệch tổng điểm/trạng thái giữa các lần{(scoreDiff.Count > 0 ? ": " + string.Join(", ", scoreDiff) : "")}");
        sb.AppendLine($"            {detailDiff.Count}/{rows.Count} bài lệch chi tiết (mức ý chính, trọng tâm, diễn đạt, mã lỗi){(detailDiff.Count > 0 ? ": " + string.Join(", ", detailDiff) : "")}");
    }
    var expDiff = rows.Where(ExpectationDiffers).Select(r => $"{r.Sample.Id}(kỳ vọng {r.Sample.ExpectedResult}/{Num(r.Sample.ExpectedTotal)}, AI {string.Join("/", r.Runs.Select(x => x.Outcome?.Rubric?.Total is { } t ? Num(t) : Status(x)))})").ToList();
    sb.AppendLine($"So với mức kỳ vọng: {expDiff.Count}/{rows.Count} bài có lần chấm khác kết quả kỳ vọng (đạt/đạt một phần/chưa đạt)");
    foreach (var d in expDiff) sb.AppendLine($"  - {d}");
    sb.AppendLine($"Chênh lệch tuyệt đối trung bình (lần 1 so với tổng kỳ vọng): {mae.ToString("0.00", CultureInfo.InvariantCulture)} điểm trên {firstRuns.Count} bài chấm được");
    if (times.Count > 0)
        sb.AppendLine($"Thời gian mỗi lượt: trung vị {times[times.Count / 2]} ms · lâu nhất {times[^1]} ms");
    sb.AppendLine($"Token: vào {tokIn:N0} · ra {tokOut:N0} · chi phí ước tính ${cost.ToString("0.0000", CultureInfo.InvariantCulture)} (giá ${Num(priceIn)}/${Num(priceOut)} mỗi 1M token vào/ra)");
    return sb.ToString();
}

internal sealed record Sample(string Id, string QuestionId, string Category, double ExpectedTotal, AttemptResult ExpectedResult, string Answer);
internal sealed record SampleFile(string? Description, List<Sample> Samples);
internal sealed record SeedQuestions(List<QuestionDto> Questions);
internal sealed record RunResult(GradingOutcome? Outcome, GraderOutput? Raw, long ElapsedMs, GraderUsage? Usage, string? Error);
internal sealed record SampleRow(Sample Sample, QuestionDto Question, List<RunResult> Runs);
