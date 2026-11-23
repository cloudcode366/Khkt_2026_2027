using System.Net;
using System.Net.Http.Json;
using Khkt.Api.Domain;
using Khkt.Api.Endpoints;
using Khkt.Api.Seed;

namespace Khkt.Api.Tests;

/// <summary>Bộ kiểm tra cấu trúc câu hỏi + mọi file seed (seed.json và Seed/questions/*.json, có thể chưa có file nào).</summary>
public class QuestionValidatorTests
{
    private static QuestionDto Mcq(string id = "q-1") => new()
    {
        Id = id, Type = QuestionType.MCQ, Skill = SkillCode.NB, Level = 1, Topic = "Nhà Trần", Prompt = "Ai?",
        Options = [new("a", "Đúng"), new("b", "Sai 1", ErrorCode.A1), new("c", "Sai 2", ErrorCode.B2)],
        CorrectOptionId = "a",
    };

    private static QuestionDto Order() => new()
    {
        Id = "o-1", Type = QuestionType.ORDER, Skill = SkillCode.SX, Level = 2, Topic = "Nhà Lý", Prompt = "Sắp xếp",
        Items = [new("e1", "Một"), new("e2", "Hai"), new("e3", "Ba")], CorrectOrder = ["e1", "e2", "e3"],
    };

    private static QuestionDto Write(QuestionType type = QuestionType.WRITE) => new()
    {
        Id = "w-1", Type = type, Skill = SkillCode.DD, Level = 3, Topic = "Lam Sơn", Prompt = "Viết",
        KeyPoints = ["Ý 1"], SampleAnswer = "Bài mẫu",
    };

    [Fact]
    public void ValidQuestions_PassForEveryType()
    {
        Assert.Empty(QuestionValidator.Validate(Mcq(), requireTopic: true));
        Assert.Empty(QuestionValidator.Validate(Order()));
        Assert.Empty(QuestionValidator.Validate(Write()));
        Assert.Empty(QuestionValidator.Validate(Write(QuestionType.SPEAK)));
    }

    [Fact]
    public void InvalidQuestions_AreReported()
    {
        Assert.NotEmpty(QuestionValidator.Validate(Mcq("Q 1")));
        Assert.NotEmpty(QuestionValidator.Validate(Mcq() with { Topic = null }, requireTopic: true));
        Assert.Empty(QuestionValidator.Validate(Mcq() with { Topic = null }));
        Assert.NotEmpty(QuestionValidator.Validate(Mcq() with { Level = 4 }));
        Assert.NotEmpty(QuestionValidator.Validate(Mcq() with { Prompt = new string('x', 501) }));
        Assert.NotEmpty(QuestionValidator.Validate(Mcq() with { Hint = new string('x', 301) }));
        Assert.NotEmpty(QuestionValidator.Validate(Mcq() with { Passage = new string('x', 1501) }));
        Assert.NotEmpty(QuestionValidator.Validate(Mcq() with { CorrectOptionId = "z" }));
        Assert.NotEmpty(QuestionValidator.Validate(Mcq() with { Options = [new("a", "Đúng"), new("b", "Sai", ErrorCode.A1)] }));
        Assert.NotEmpty(QuestionValidator.Validate(Mcq() with { Options = [new("a", "Đúng", ErrorCode.A1), new("b", "S", ErrorCode.A1), new("c", "S", ErrorCode.A1)] }));
        Assert.NotEmpty(QuestionValidator.Validate(Mcq() with { Options = [new("a", "Đúng"), new("b", "S"), new("c", "S", ErrorCode.A1)] }));
        Assert.Empty(QuestionValidator.Validate(Mcq() with { Options = [new("a", "Đúng"), new("b", "S", ErrorCode.C4), new("c", "S", ErrorCode.C1)] }));
        Assert.NotEmpty(QuestionValidator.Validate(Mcq() with { Options = [new("a", "Đúng"), new("b", "S", ErrorCode.D1), new("c", "S", ErrorCode.A1)] }));
        Assert.NotEmpty(QuestionValidator.Validate(Mcq() with { Options = [new("a", "Đúng"), new("b", "S", ErrorCode.OTHER), new("c", "S", ErrorCode.A1)] }));
        Assert.NotEmpty(QuestionValidator.Validate(Order() with { CorrectOrder = ["e1", "e2"] }));
        Assert.NotEmpty(QuestionValidator.Validate(Order() with { CorrectOrder = ["e1", "e2", "e9"] }));
        Assert.NotEmpty(QuestionValidator.Validate(Order() with { Items = [new("e1", "Một"), new("e2", "Hai")], CorrectOrder = ["e1", "e2"] }));
        Assert.NotEmpty(QuestionValidator.Validate(Order() with { OrderErrorCode = ErrorCode.D1 }));
        Assert.NotEmpty(QuestionValidator.Validate(Write() with { KeyPoints = [] }));
        Assert.NotEmpty(QuestionValidator.Validate(Write() with { KeyPoints = ["1", "2", "3", "4"] }));
        Assert.NotEmpty(QuestionValidator.Validate(Write() with { SampleAnswer = " " }));
    }

    [Fact]
    public void Normalize_FillsDefaults_AndDropsForeignFields()
    {
        var mcq = QuestionValidator.Normalize(Mcq() with
        {
            Prompt = "  Ai? ", Hint = " ", KeyPoints = ["x"],
            Options = [new("a", " Đúng "), new("b", "Sai"), new("c", "Sai 2", ErrorCode.B2)],
        });
        Assert.Equal("Ai?", mcq.Prompt);
        Assert.Null(mcq.Hint);
        Assert.Null(mcq.KeyPoints);
        Assert.Equal([null, ErrorCode.A1, ErrorCode.B2], mcq.Options!.Select(o => o.ErrorCode));
        Assert.Equal("Đúng", mcq.Options![0].Text);

        var order = QuestionValidator.Normalize(Order() with { CorrectOrder = null, Options = [new("a", "x")] });
        Assert.Equal(["e1", "e2", "e3"], order.CorrectOrder);
        Assert.Equal(ErrorCode.B4, order.OrderErrorCode);
        Assert.Null(order.Options);
    }

    [Fact]
    public void AllSeedQuestionFiles_PassValidator_AndIdsAreUnique()
    {
        var legacy = DemoSeeder.Load().Questions;
        Assert.All(legacy, q => Assert.Empty(QuestionValidator.Validate(q)));

        // Thư mục có thể chưa có file nào (nội dung đang soạn) — vẫn phải qua.
        var files = SeedQuestions.LoadAll();
        var errors = files.SelectMany(f => f.Errors).ToList();
        Assert.True(errors.Count == 0, string.Join("\n", errors.Take(50)));

        var ids = legacy.Select(q => q.Id).Concat(files.SelectMany(f => f.Questions).Select(q => q.Id)).ToList();
        var dup = ids.GroupBy(i => i).Where(g => g.Count() > 1).Select(g => g.Key).ToList();
        Assert.True(dup.Count == 0, "Trùng id: " + string.Join(", ", dup));
    }

    private static string? FindSeedQuestionsDir()
    {
        for (var d = new DirectoryInfo(AppContext.BaseDirectory); d is not null; d = d.Parent)
        {
            var p = Path.Combine(d.FullName, "src", "Khkt.Api", "Seed", "questions");
            if (Directory.Exists(p)) return p;
        }
        return null;
    }

    [Fact]
    public void SeedParser_ReportsBadFiles()
    {
        static SeedQuestions.SeedQuestionFile P(string json) =>
            SeedQuestions.Parse("x.json", new MemoryStream(System.Text.Encoding.UTF8.GetBytes(json)));
        Assert.NotEmpty(P("{").Errors);
        Assert.NotEmpty(P("{}").Errors);
        Assert.Empty(P("[]").Errors);
        var r = P("""[{"id":"a-1","type":"WRITE","skill":"DD","level":1,"topic":"T","prompt":"P","keyPoints":["k"],"sampleAnswer":"s"},{"id":"a-2","type":"XX"}]""");
        Assert.Single(r.Questions);
        Assert.Single(r.Errors);
    }
}

/// <summary>API ngân hàng câu hỏi: quyền, lọc, nhập (dryRun / thật), ẩn/hiện.</summary>
public class QuestionBankApiTests : IDisposable
{
    private readonly ApiFactory factory = new();
    public void Dispose() => factory.Dispose();

    private static async Task<T> Ok<T>(HttpResponseMessage res)
    {
        Assert.True(res.IsSuccessStatusCode, $"{(int)res.StatusCode}: {await res.Content.ReadAsStringAsync()}");
        return (await res.Content.ReadFromJsonAsync<T>(ApiFactory.Json))!;
    }

    private static object NewMcq(string? id, string topic = "Bài nhập thử") => new
    {
        id, type = "MCQ", skill = "NB", level = 1, topic, prompt = "Ai dời đô về Thăng Long?",
        options = new object[] { new { id = "a", text = "Lý Công Uẩn" }, new { id = "b", text = "Lê Hoàn" }, new { id = "c", text = "Ngô Quyền", errorCode = "A2" } },
        correctOptionId = "a",
    };

    [Fact]
    public async Task Student_IsForbidden()
    {
        var (hs, _) = await factory.LoginAsync("an.150313");
        Assert.Equal(HttpStatusCode.Forbidden, (await hs.GetAsync("/api/questions")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await hs.GetAsync("/api/questions/topics")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await hs.PostAsJsonAsync("/api/questions/import", new { questions = new[] { NewMcq(null) }, dryRun = true })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await hs.PutAsJsonAsync("/api/questions/nb-1/hidden", new { hidden = true })).StatusCode);
    }

    [Fact]
    public async Task Teacher_ListsAndFilters_WithAttemptCounts()
    {
        var (gv, _) = await factory.LoginAsync("gv.lan");
        var all = await Ok<List<QuestionBankItem>>(await gv.GetAsync("/api/questions"));
        Assert.True(all.Count >= 29);
        Assert.Contains(all, i => i.AttemptCount > 0);
        var nb1 = await Ok<List<QuestionBankItem>>(await gv.GetAsync("/api/questions?skill=NB&level=1&type=MCQ"));
        Assert.NotEmpty(nb1);
        Assert.All(nb1, i => Assert.True(i.Question.Skill == SkillCode.NB && i.Question.Level == 1 && i.Question.Type == QuestionType.MCQ));
        Assert.Equal(HttpStatusCode.BadRequest, (await gv.GetAsync("/api/questions?skill=XX")).StatusCode);
    }

    [Fact]
    public async Task Import_DryRunReportsRows_ThenImports_AndHideWorks()
    {
        var (gv, _) = await factory.LoginAsync("gv.lan");
        Task<HttpResponseMessage> Import(object[] qs, bool dryRun) =>
            gv.PostAsJsonAsync("/api/questions/import", new { questions = qs, dryRun }, ApiFactory.Json);

        var bad = await Ok<ImportResponse>(await Import(
        [
            NewMcq(null),
            NewMcq("nb-1"), // trùng câu đã có
            new { type = "ORDER", skill = "SX", level = 2, topic = "T", prompt = "Sắp xếp", items = new[] { new { id = "e1", text = "A" }, new { id = "e2", text = "B" } } },
            new { type = "XX", skill = "NB", level = 1, prompt = "?" },
        ], dryRun: true));
        Assert.Equal(0, bad.Created);
        Assert.Equal([2, 3, 4], bad.Errors.Select(e => e.Row).Distinct());

        var preview = await Ok<ImportResponse>(await Import([NewMcq(null), NewMcq("gv-tu-dat")], dryRun: true));
        Assert.Equal(2, preview.Created);
        Assert.Empty(preview.Errors);
        Assert.StartsWith("gv-", preview.Questions[0].Id);
        Assert.Equal(ErrorCode.A1, preview.Questions[0].Options![1].ErrorCode); // mã lỗi trống → A1
        Assert.DoesNotContain((await Ok<List<QuestionBankItem>>(await gv.GetAsync("/api/questions"))), i => i.Question.Id == "gv-tu-dat");

        var done = await Ok<ImportResponse>(await Import([NewMcq(null), NewMcq("gv-tu-dat")], dryRun: false));
        Assert.Equal(2, done.Created);
        var mine = await Ok<List<QuestionBankItem>>(await gv.GetAsync("/api/questions?topic=" + Uri.EscapeDataString("bài nhập thử")));
        Assert.Equal(2, mine.Count);
        Assert.All(mine, i => Assert.Equal("gv-lan", i.CreatedBy));
        Assert.Contains("Bài nhập thử", await Ok<List<string>>(await gv.GetAsync("/api/questions/topics")));

        var again = await Ok<ImportResponse>(await Import([NewMcq("gv-tu-dat"), NewMcq("x-1"), NewMcq("x-1")], dryRun: false));
        Assert.Equal(0, again.Created);
        Assert.Equal([1, 3], again.Errors.Select(e => e.Row));

        var (bgh, _) = await factory.LoginAsync("bgh.hung");
        var hidden = await Ok<QuestionBankItem>(await bgh.PutAsJsonAsync("/api/questions/gv-tu-dat/hidden", new { hidden = true }, ApiFactory.Json));
        Assert.True(hidden.Hidden);
        Assert.DoesNotContain(await Ok<List<QuestionBankItem>>(await gv.GetAsync("/api/questions")), i => i.Question.Id == "gv-tu-dat");
        Assert.Contains(await Ok<List<QuestionBankItem>>(await gv.GetAsync("/api/questions?includeHidden=true")), i => i.Question.Id == "gv-tu-dat" && i.Hidden);
        Assert.Equal(HttpStatusCode.NotFound, (await gv.PutAsJsonAsync("/api/questions/khong-co/hidden", new { hidden = true })).StatusCode);

        Assert.Equal(HttpStatusCode.BadRequest, (await Import([], dryRun: true)).StatusCode);

        // Câu sắp xếp: sự kiện nhập theo đúng thứ tự → items được xáo (app hiển thị items nguyên thứ tự), correctOrder giữ nguyên.
        var order = await Ok<ImportResponse>(await Import(
        [
            new { type = "ORDER", skill = "SX", level = 2, topic = "T", prompt = "Sắp xếp", items = new[] { new { id = "e1", text = "A" }, new { id = "e2", text = "B" }, new { id = "e3", text = "C" } } },
        ], dryRun: false));
        Assert.Empty(order.Errors);
        var oq = order.Questions[0];
        Assert.Equal(["e1", "e2", "e3"], oq.CorrectOrder!);
        Assert.NotEqual(oq.CorrectOrder!, oq.Items!.Select(i => i.Id).ToList());
        Assert.Equal(["e1", "e2", "e3"], oq.Items!.Select(i => i.Id).Order());
    }
}
