using System.Net;
using System.Net.Http.Json;
using Khkt.Api.Data;
using Khkt.Api.Domain;
using Khkt.Api.Endpoints;
using Khkt.Api.Seed;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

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

/// <summary>
/// Bộ câu theo giáo viên: câu chung (có sẵn / BGH nhập) + câu riêng của giáo viên; ẩn theo giáo viên / BGH toàn trường.
/// Lớp 7B (giáo viên gv-mai) được tạo thêm, chuyển hs-binh từ 7A sang.
/// </summary>
public class TeacherQuestionSetTests : IDisposable
{
    private readonly ApiFactory factory = new();
    public void Dispose() => factory.Dispose();

    private static async Task<T> Ok<T>(HttpResponseMessage res)
    {
        Assert.True(res.IsSuccessStatusCode, $"{(int)res.StatusCode}: {await res.Content.ReadAsStringAsync()}");
        return (await res.Content.ReadFromJsonAsync<T>(ApiFactory.Json))!;
    }

    private static object NewMcq(string id) => new
    {
        id, type = "MCQ", skill = "NB", level = 1, topic = "Bộ riêng", prompt = "Ai dời đô về Thăng Long?",
        options = new object[] { new { id = "a", text = "Lý Công Uẩn" }, new { id = "b", text = "Lê Hoàn" }, new { id = "c", text = "Ngô Quyền" } },
        correctOptionId = "a",
    };

    private async Task WithDb(Func<AppDbContext, Task> run)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await run(db);
        await db.SaveChangesAsync();
    }

    /// <summary>Thu nhỏ ngân hàng: chỉ còn vài câu chung (không phụ thuộc Seed/questions), thêm giáo viên + lớp 7B.</summary>
    private async Task SetupTwoClasses()
    {
        await WithDb(async db =>
        {
            string[] keep = ["q-nb-1", "q-nb-2", "q-yc-1"];
            db.Questions.RemoveRange(db.Questions.Where(q => !keep.Contains(q.Id)));
            var lan = await db.Users.FirstAsync(u => u.Id == "gv-lan");
            db.Users.Add(new UserEntity
            {
                Id = "gv-mai", Role = Role.TEACHER, FullName = "Trần Thị Mai", Username = "gv.mai", PasswordHash = lan.PasswordHash, ClassIds = ["class-7b"],
            });
            var c7a = await db.Classes.FirstAsync(c => c.Id == "class-7a");
            c7a.StudentIds = [.. c7a.StudentIds.Where(s => s != "hs-binh")];
            db.Classes.Add(new ClassEntity { Id = "class-7b", Name = "7B", TeacherId = "gv-mai", StudentIds = ["hs-binh"] });
            var binh = await db.Users.FirstAsync(u => u.Id == "hs-binh");
            binh.ClassIds = ["class-7b"];
        });
    }

    private async Task<List<string>> PracticeIds(string username)
    {
        var (c, _) = await factory.LoginAsync(username);
        var s = (await c.GetFromJsonAsync<PracticeSessionDto>("/api/practice/session", ApiFactory.Json))!;
        return [.. s.Questions.Select(q => q.Id).Order(StringComparer.Ordinal)];
    }

    [Fact]
    public async Task PrivateQuestions_OnlyForOwnClass_AndInvisibleToOtherTeachers()
    {
        await SetupTwoClasses();
        var (lan, _) = await factory.LoginAsync("gv.lan");
        var (mai, _) = await factory.LoginAsync("gv.mai");
        var (bgh, _) = await factory.LoginAsync("bgh.hung");
        await Ok<ImportResponse>(await lan.PostAsJsonAsync("/api/questions/import", new { questions = new[] { NewMcq("gv-lan-1") }, dryRun = false }, ApiFactory.Json));
        await Ok<ImportResponse>(await mai.PostAsJsonAsync("/api/questions/import", new { questions = new[] { NewMcq("gv-mai-1") }, dryRun = false }, ApiFactory.Json));
        await Ok<ImportResponse>(await bgh.PostAsJsonAsync("/api/questions/import", new { questions = new[] { NewMcq("bgh-1") }, dryRun = false }, ApiFactory.Json));

        // Luyện tập: lớp 7A (an) nhận câu chung + câu của Lan + câu BGH; lớp 7B (binh) nhận câu chung + câu của Mai + câu BGH.
        Assert.Equal(["bgh-1", "gv-lan-1", "q-nb-1", "q-nb-2", "q-yc-1"], await PracticeIds("an.150313"));
        Assert.Equal(["bgh-1", "gv-mai-1", "q-nb-1", "q-nb-2", "q-yc-1"], await PracticeIds("binh.220713"));

        // Ngân hàng: Lan không thấy câu của Mai; lọc theo nguồn.
        var lanAll = await Ok<List<QuestionBankItem>>(await lan.GetAsync("/api/questions"));
        Assert.Equal(["bgh-1", "gv-lan-1", "q-nb-1", "q-nb-2", "q-yc-1"], lanAll.Select(i => i.Question.Id).Order(StringComparer.Ordinal));
        var own = lanAll.Single(i => i.Question.Id == "gv-lan-1");
        Assert.Equal("gv-lan", own.OwnerId);
        Assert.False(string.IsNullOrEmpty(own.OwnerName));
        Assert.Null(lanAll.Single(i => i.Question.Id == "bgh-1").OwnerId); // BGH nhập = câu chung
        Assert.Equal(["gv-lan-1"], (await Ok<List<QuestionBankItem>>(await lan.GetAsync("/api/questions?scope=mine"))).Select(i => i.Question.Id));
        Assert.DoesNotContain(await Ok<List<QuestionBankItem>>(await lan.GetAsync("/api/questions?scope=shared")), i => i.OwnerId is not null);
        Assert.Empty(await Ok<List<QuestionBankItem>>(await lan.GetAsync("/api/questions?ownerId=gv-mai")));
        Assert.Equal(HttpStatusCode.BadRequest, (await lan.GetAsync("/api/questions?scope=xx")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await lan.PutAsJsonAsync("/api/questions/gv-mai-1/hidden", new { hidden = true })).StatusCode);
        // Mã câu vẫn duy nhất toàn ngân hàng.
        var dup = await Ok<ImportResponse>(await lan.PostAsJsonAsync("/api/questions/import", new { questions = new[] { NewMcq("gv-mai-1") }, dryRun = true }, ApiFactory.Json));
        Assert.Single(dup.Errors);

        // BGH thấy mọi câu, lọc theo giáo viên.
        Assert.Equal(6, (await Ok<List<QuestionBankItem>>(await bgh.GetAsync("/api/questions"))).Count);
        var maiOnly = await Ok<List<QuestionBankItem>>(await bgh.GetAsync("/api/questions?ownerId=gv-mai"));
        Assert.Equal(["gv-mai-1"], maiOnly.Select(i => i.Question.Id));
        Assert.Equal("Trần Thị Mai", maiOnly[0].OwnerName);

        // Đổi giáo viên lớp 7B sang Lan → binh nhận câu của Lan, không còn câu của Mai.
        Assert.True((await bgh.PutAsJsonAsync("/api/classes/class-7b", new { teacherId = "gv-lan" }, ApiFactory.Json)).IsSuccessStatusCode);
        Assert.Equal(["bgh-1", "gv-lan-1", "q-nb-1", "q-nb-2", "q-yc-1"], await PracticeIds("binh.220713"));
    }

    [Fact]
    public async Task TeacherHide_OnlyAffectsOwnClass_SchoolHide_AffectsAll()
    {
        await SetupTwoClasses();
        var (lan, _) = await factory.LoginAsync("gv.lan");
        var (mai, _) = await factory.LoginAsync("gv.mai");
        var (bgh, _) = await factory.LoginAsync("bgh.hung");

        var hidden = await Ok<QuestionBankItem>(await lan.PutAsJsonAsync("/api/questions/q-nb-1/hidden", new { hidden = true }, ApiFactory.Json));
        Assert.True(hidden.Hidden);
        Assert.False(hidden.HiddenBySchool);
        Assert.DoesNotContain("q-nb-1", await PracticeIds("an.150313"));
        Assert.Contains("q-nb-1", await PracticeIds("binh.220713"));
        // Mai vẫn thấy câu không ẩn; BGH thấy câu không bị ẩn toàn trường.
        Assert.Contains(await Ok<List<QuestionBankItem>>(await mai.GetAsync("/api/questions")), i => i.Question.Id == "q-nb-1" && !i.Hidden);
        Assert.Contains(await Ok<List<QuestionBankItem>>(await bgh.GetAsync("/api/questions")), i => i.Question.Id == "q-nb-1" && !i.Hidden);
        Assert.DoesNotContain(await Ok<List<QuestionBankItem>>(await lan.GetAsync("/api/questions")), i => i.Question.Id == "q-nb-1");

        // Lan hiện lại → lớp 7A nhận lại.
        Assert.False((await Ok<QuestionBankItem>(await lan.PutAsJsonAsync("/api/questions/q-nb-1/hidden", new { hidden = false }, ApiFactory.Json))).Hidden);
        Assert.Contains("q-nb-1", await PracticeIds("an.150313"));

        // BGH ẩn toàn trường → không lớp nào nhận; giáo viên không bỏ ẩn được.
        var school = await Ok<QuestionBankItem>(await bgh.PutAsJsonAsync("/api/questions/q-nb-2/hidden", new { hidden = true }, ApiFactory.Json));
        Assert.True(school.Hidden && school.HiddenBySchool);
        Assert.DoesNotContain("q-nb-2", await PracticeIds("an.150313"));
        Assert.DoesNotContain("q-nb-2", await PracticeIds("binh.220713"));
        Assert.Equal(HttpStatusCode.Conflict, (await mai.PutAsJsonAsync("/api/questions/q-nb-2/hidden", new { hidden = false })).StatusCode);
        var maiView = (await Ok<List<QuestionBankItem>>(await mai.GetAsync("/api/questions?includeHidden=true"))).Single(i => i.Question.Id == "q-nb-2");
        Assert.True(maiView.Hidden && maiView.HiddenBySchool);

        // Giáo viên ẩn câu đã bị BGH ẩn → giữ ẩn của lớp mình khi BGH bỏ ẩn.
        Assert.True((await mai.PutAsJsonAsync("/api/questions/q-nb-2/hidden", new { hidden = true }, ApiFactory.Json)).IsSuccessStatusCode);
        await Ok<QuestionBankItem>(await bgh.PutAsJsonAsync("/api/questions/q-nb-2/hidden", new { hidden = false }, ApiFactory.Json));
        Assert.Contains("q-nb-2", await PracticeIds("an.150313"));
        Assert.DoesNotContain("q-nb-2", await PracticeIds("binh.220713"));
    }
}
