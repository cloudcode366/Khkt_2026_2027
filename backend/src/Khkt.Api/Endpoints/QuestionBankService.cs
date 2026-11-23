using System.Globalization;
using System.Text.Json;
using Khkt.Api.Data;
using Khkt.Api.Domain;
using Microsoft.EntityFrameworkCore;

namespace Khkt.Api.Endpoints;

/// <param name="AttemptCount">Số bài làm (mọi học sinh) đã nộp cho câu này.</param>
/// <param name="CreatedBy">Mã người nhập; null = nội dung có sẵn.</param>
public sealed record QuestionBankItem(QuestionDto Question, bool Hidden, int AttemptCount, string? CreatedBy, string? CreatedAt);

public sealed record QuestionFilter(string? Topic, SkillCode? Skill, int? Level, QuestionType? Type, bool IncludeHidden);

/// <param name="Questions">Mảng câu hỏi dạng Question (id có thể trống → tự sinh).</param>
/// <param name="DryRun">true = chỉ kiểm tra, không lưu (xem trước).</param>
public sealed record ImportRequest(List<JsonElement>? Questions, bool DryRun);

/// <param name="Row">Thứ tự câu trong mảng <c>questions</c> gửi lên, bắt đầu từ 1.</param>
public sealed record ImportError(int Row, string Message);

/// <param name="Created">Số câu đã thêm (dryRun: số câu sẽ thêm). Có lỗi thì không thêm câu nào (0).</param>
/// <param name="Questions">Các câu hợp lệ đã chuẩn hoá (kèm id đã sinh), cùng thứ tự gửi lên.</param>
public sealed record ImportResponse(int Created, List<ImportError> Errors, List<QuestionDto> Questions);

public sealed record HiddenRequest(bool Hidden);

/// <summary>
/// Ngân hàng câu hỏi cho giáo viên / BGH: danh sách + lọc, chủ đề, nhập hàng loạt (từ Excel ở web), ẩn/hiện.
/// Câu hỏi lưu dạng JSON nên lọc theo trường trong bộ nhớ (ngân hàng cỡ vài nghìn câu).
/// </summary>
public sealed class QuestionBankService(AppDbContext db, WeekClock clock)
{
    public const int MaxImport = 500;
    public const string GeneratedIdPrefix = "gv-";

    private static void RequireStaff(UserEntity actor) => AccessService.RequireRole(actor, Role.TEACHER, Role.PRINCIPAL);

    private static string? Iso(DateTimeOffset? t) =>
        t?.UtcDateTime.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture);

    private static QuestionBankItem ToItem(QuestionEntity e, int attempts) => new(e.Data, e.Hidden, attempts, e.CreatedBy, Iso(e.CreatedAt));

    public async Task<List<QuestionBankItem>> ListAsync(UserEntity actor, QuestionFilter f, CancellationToken ct)
    {
        RequireStaff(actor);
        var all = await db.Questions.AsNoTracking().ToListAsync(ct);
        var topic = f.Topic?.Trim();
        var rows = all
            .Where(q => f.IncludeHidden || !q.Hidden)
            .Where(q => string.IsNullOrEmpty(topic) || string.Equals(q.Data.Topic, topic, StringComparison.OrdinalIgnoreCase))
            .Where(q => f.Skill is null || q.Data.Skill == f.Skill)
            .Where(q => f.Level is null || q.Data.Level == f.Level)
            .Where(q => f.Type is null || q.Data.Type == f.Type)
            .ToList();
        var counts = await AttemptCountsAsync(ct);
        return rows
            .OrderBy(q => q.Data.Topic ?? "￿", StringComparer.Ordinal)
            .ThenBy(q => q.Data.Skill).ThenBy(q => q.Data.Level).ThenBy(q => q.Id, StringComparer.Ordinal)
            .Select(q => ToItem(q, counts.GetValueOrDefault(q.Id)))
            .ToList();
    }

    private async Task<Dictionary<string, int>> AttemptCountsAsync(CancellationToken ct) =>
        await db.Attempts.AsNoTracking().GroupBy(a => a.QuestionId).Select(g => new { g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Key, x => x.Count, ct);

    public async Task<List<string>> TopicsAsync(UserEntity actor, CancellationToken ct)
    {
        RequireStaff(actor);
        var all = await db.Questions.AsNoTracking().ToListAsync(ct);
        var vi = StringComparer.Create(CultureInfo.GetCultureInfo("vi-VN"), CompareOptions.IgnoreCase);
        return all.Select(q => q.Data.Topic).OfType<string>().Where(t => t.Length > 0)
            .Distinct(StringComparer.OrdinalIgnoreCase).Order(vi).ToList();
    }

    public async Task<ImportResponse> ImportAsync(UserEntity actor, ImportRequest body, CancellationToken ct)
    {
        RequireStaff(actor);
        var input = body.Questions ?? [];
        if (input.Count == 0) throw ApiException.BadRequest("Chưa có câu hỏi nào để nhập.");
        if (input.Count > MaxImport) throw ApiException.BadRequest($"Mỗi lần nhập tối đa {MaxImport} câu.");

        var taken = (await db.Questions.AsNoTracking().Select(q => q.Id).ToListAsync(ct)).ToHashSet(StringComparer.Ordinal);
        var errors = new List<ImportError>();
        var valid = new List<QuestionDto>();
        var inFile = new HashSet<string>(StringComparer.Ordinal);

        for (var i = 0; i < input.Count; i++)
        {
            var row = i + 1;
            var parsed = QuestionValidator.TryParse(input[i], out var parseError, allowMissingId: true);
            if (parsed is null)
            {
                errors.Add(new ImportError(row, parseError!));
                continue;
            }
            var q = QuestionValidator.Normalize(parsed);
            var rowErrors = new List<string>();
            if (q.Id.Length == 0)
            {
                q = q with { Id = NewId(taken, inFile) };
            }
            else if (taken.Contains(q.Id))
            {
                rowErrors.Add($"Mã câu \"{q.Id}\" đã có trong ngân hàng.");
            }
            else if (inFile.Contains(q.Id))
            {
                rowErrors.Add($"Mã câu \"{q.Id}\" bị trùng trong file.");
            }
            inFile.Add(q.Id);
            rowErrors.AddRange(QuestionValidator.Validate(q, requireTopic: true));
            if (rowErrors.Count == 0) valid.Add(ShuffleOrderItems(q));
            else errors.AddRange(rowErrors.Select(m => new ImportError(row, m)));
        }

        // Có lỗi → không nhập câu nào (sửa file rồi nhập lại), tránh nhập một nửa.
        if (errors.Count > 0) return new ImportResponse(0, errors, valid);
        if (!body.DryRun)
        {
            var now = clock.Now;
            db.Questions.AddRange(valid.Select(q => new QuestionEntity { Id = q.Id, Data = q, CreatedBy = actor.Id, CreatedAt = now }));
            await db.SaveChangesAsync(ct);
        }
        return new ImportResponse(valid.Count, errors, valid);
    }

    /// <summary>
    /// Câu sắp xếp nhập từ Excel có sự kiện theo đúng thứ tự (Sự kiện 1..5) mà app hiển thị <c>items</c> nguyên thứ tự lưu
    /// → xáo trộn <c>items</c> (giữ <c>correctOrder</c>) để học sinh không thấy sẵn đáp án. Xáo theo mã câu (ổn định).
    /// </summary>
    internal static QuestionDto ShuffleOrderItems(QuestionDto q)
    {
        if (q.Type != QuestionType.ORDER || q.Items is not { Count: >= 2 } items || q.CorrectOrder is null) return q;
        if (!items.Select(i => i.Id).SequenceEqual(q.CorrectOrder, StringComparer.Ordinal)) return q;
        var seed = 17;
        foreach (var c in q.Id) seed = unchecked(seed * 31 + c);
        var rnd = new Random(seed);
        var shuffled = items.OrderBy(_ => rnd.Next()).ToList();
        // Trùng thứ tự đúng thì xoay 1 vị trí (n ≥ 2 nên chắc chắn khác).
        if (shuffled.Select(i => i.Id).SequenceEqual(q.CorrectOrder, StringComparer.Ordinal)) shuffled = [.. shuffled.Skip(1), shuffled[0]];
        return q with { Items = shuffled };
    }

    private static string NewId(HashSet<string> taken, HashSet<string> inFile)
    {
        while (true)
        {
            var id = GeneratedIdPrefix + Guid.NewGuid().ToString("N")[..8];
            if (!taken.Contains(id) && !inFile.Contains(id)) return id;
        }
    }

    public async Task<QuestionBankItem> SetHiddenAsync(UserEntity actor, string id, HiddenRequest body, CancellationToken ct)
    {
        RequireStaff(actor);
        var q = await db.Questions.FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw ApiException.NotFound("Không tìm thấy câu hỏi.");
        if (q.Hidden != body.Hidden)
        {
            q.Hidden = body.Hidden;
            await db.SaveChangesAsync(ct);
        }
        var attempts = await db.Attempts.AsNoTracking().CountAsync(a => a.QuestionId == id, ct);
        return ToItem(q, attempts);
    }
}
