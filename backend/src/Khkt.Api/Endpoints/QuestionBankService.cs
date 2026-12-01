using System.Globalization;
using System.Text.Json;
using Khkt.Api.Data;
using Khkt.Api.Domain;
using Microsoft.EntityFrameworkCore;

namespace Khkt.Api.Endpoints;

/// <param name="AttemptCount">Số bài làm (mọi học sinh) đã nộp cho câu này.</param>
/// <param name="CreatedBy">Mã người nhập; null = nội dung có sẵn.</param>
/// <param name="Hidden">Ẩn với người xem: giáo viên = BGH ẩn toàn trường hoặc chính giáo viên đã ẩn; BGH = ẩn toàn trường.</param>
/// <param name="OwnerId">Giáo viên sở hữu câu riêng; null = câu chung.</param>
/// <param name="OwnerName">Tên giáo viên sở hữu (khi có OwnerId).</param>
/// <param name="HiddenBySchool">BGH đã ẩn câu toàn trường (giáo viên không bỏ ẩn được).</param>
public sealed record QuestionBankItem(QuestionDto Question, bool Hidden, int AttemptCount, string? CreatedBy, string? CreatedAt,
    string? OwnerId = null, string? OwnerName = null, bool HiddenBySchool = false);

/// <summary>Nguồn câu trong ngân hàng.</summary>
public enum QuestionScope
{
    /// <summary>Mọi câu người xem thấy được.</summary>
    All,
    /// <summary>Câu chung (có sẵn / BGH nhập).</summary>
    Shared,
    /// <summary>Câu do chính người xem nhập.</summary>
    Mine,
}

/// <param name="OwnerId">Chỉ BGH: câu riêng của giáo viên này.</param>
public sealed record QuestionFilter(string? Topic, SkillCode? Skill, int? Level, QuestionType? Type, bool IncludeHidden,
    QuestionScope Scope = QuestionScope.All, string? OwnerId = null)
{
    public static QuestionScope ParseScope(string? s) => s?.Trim().ToLowerInvariant() switch
    {
        null or "" or "all" => QuestionScope.All,
        "shared" => QuestionScope.Shared,
        "mine" => QuestionScope.Mine,
        _ => throw ApiException.BadRequest("scope phải là all, shared hoặc mine."),
    };
}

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
/// Bộ câu theo giáo viên: giáo viên chỉ thấy câu chung + câu riêng của mình; ẩn của giáo viên chỉ áp cho lớp mình,
/// ẩn của BGH áp toàn trường. Design: .trellis/tasks/11-25-teacher-question-sets/design.md.
/// </summary>
public sealed class QuestionBankService(AppDbContext db, WeekClock clock)
{
    public const int MaxImport = 500;
    public const string GeneratedIdPrefix = "gv-";

    private static void RequireStaff(UserEntity actor) => AccessService.RequireRole(actor, Role.TEACHER, Role.PRINCIPAL);

    private static string? Iso(DateTimeOffset? t) =>
        t?.UtcDateTime.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture);

    /// <summary>Giáo viên chỉ thấy câu chung và câu riêng của mình; BGH thấy mọi câu.</summary>
    internal static bool VisibleTo(UserEntity actor, QuestionEntity q) =>
        actor.Role != Role.TEACHER || q.OwnerTeacherId is null || q.OwnerTeacherId == actor.Id;

    /// <summary>Mã các câu giáo viên đã tự ẩn (BGH: rỗng — BGH dùng cờ Hidden toàn trường).</summary>
    private async Task<HashSet<string>> OwnHidesAsync(UserEntity actor, CancellationToken ct) =>
        actor.Role == Role.TEACHER
            ? (await db.QuestionHides.AsNoTracking().Where(h => h.TeacherId == actor.Id).Select(h => h.QuestionId).ToListAsync(ct))
                .ToHashSet(StringComparer.Ordinal)
            : [];

    private async Task<Dictionary<string, string>> OwnerNamesAsync(IEnumerable<QuestionEntity> rows, CancellationToken ct)
    {
        var ids = rows.Select(q => q.OwnerTeacherId).OfType<string>().Distinct().ToList();
        if (ids.Count == 0) return [];
        return await db.Users.AsNoTracking().Where(u => ids.Contains(u.Id)).ToDictionaryAsync(u => u.Id, u => u.FullName, ct);
    }

    private static QuestionBankItem ToItem(QuestionEntity e, int attempts, bool hiddenForViewer, Dictionary<string, string> names) =>
        new(e.Data, hiddenForViewer, attempts, e.CreatedBy, Iso(e.CreatedAt), e.OwnerTeacherId,
            e.OwnerTeacherId is { } o ? names.GetValueOrDefault(o) : null, e.Hidden);

    public async Task<List<QuestionBankItem>> ListAsync(UserEntity actor, QuestionFilter f, CancellationToken ct)
    {
        RequireStaff(actor);
        var all = await db.Questions.AsNoTracking().ToListAsync(ct);
        var ownHides = await OwnHidesAsync(actor, ct);
        bool HiddenFor(QuestionEntity q) => q.Hidden || ownHides.Contains(q.Id);
        var topic = f.Topic?.Trim();
        var ownerId = f.OwnerId?.Trim();
        var rows = all
            .Where(q => VisibleTo(actor, q))
            .Where(q => f.Scope switch
            {
                QuestionScope.Shared => q.OwnerTeacherId is null,
                QuestionScope.Mine => q.CreatedBy == actor.Id,
                _ => true,
            })
            // Giáo viên lọc theo giáo viên khác → không có câu nào (không lộ câu riêng của người khác).
            .Where(q => string.IsNullOrEmpty(ownerId) || q.OwnerTeacherId == ownerId)
            .Where(q => f.IncludeHidden || !HiddenFor(q))
            .Where(q => string.IsNullOrEmpty(topic) || string.Equals(q.Data.Topic, topic, StringComparison.OrdinalIgnoreCase))
            .Where(q => f.Skill is null || q.Data.Skill == f.Skill)
            .Where(q => f.Level is null || q.Data.Level == f.Level)
            .Where(q => f.Type is null || q.Data.Type == f.Type)
            .ToList();
        var counts = await AttemptCountsAsync(ct);
        var names = await OwnerNamesAsync(rows, ct);
        return rows
            .OrderBy(q => q.Data.Topic ?? "￿", StringComparer.Ordinal)
            .ThenBy(q => q.Data.Skill).ThenBy(q => q.Data.Level).ThenBy(q => q.Id, StringComparer.Ordinal)
            .Select(q => ToItem(q, counts.GetValueOrDefault(q.Id), HiddenFor(q), names))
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
        return all.Where(q => VisibleTo(actor, q)).Select(q => q.Data.Topic).OfType<string>().Where(t => t.Length > 0)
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
            // Giáo viên nhập = câu riêng của giáo viên đó; BGH nhập = câu chung.
            var owner = actor.Role == Role.TEACHER ? actor.Id : null;
            db.Questions.AddRange(valid.Select(q => new QuestionEntity
            {
                Id = q.Id, Data = q, CreatedBy = actor.Id, CreatedAt = now, OwnerTeacherId = owner,
            }));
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
        var q = await db.Questions.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (q is null || !VisibleTo(actor, q)) throw ApiException.NotFound("Không tìm thấy câu hỏi.");
        bool hiddenForViewer;
        if (actor.Role == Role.TEACHER)
        {
            // Ẩn của giáo viên chỉ áp cho lớp mình. Câu BGH đã ẩn toàn trường thì giáo viên không bỏ ẩn được.
            var mine = await db.QuestionHides.FirstOrDefaultAsync(h => h.TeacherId == actor.Id && h.QuestionId == id, ct);
            if (body.Hidden && mine is null)
            {
                db.QuestionHides.Add(new QuestionHideEntity { TeacherId = actor.Id, QuestionId = id, CreatedAt = clock.Now });
                await db.SaveChangesAsync(ct);
            }
            else if (!body.Hidden)
            {
                if (q.Hidden) throw ApiException.Conflict("Câu này đã được ban giám hiệu ẩn toàn trường.");
                if (mine is not null)
                {
                    db.QuestionHides.Remove(mine);
                    await db.SaveChangesAsync(ct);
                }
            }
            hiddenForViewer = body.Hidden;
        }
        else
        {
            if (q.Hidden != body.Hidden)
            {
                q.Hidden = body.Hidden;
                await db.SaveChangesAsync(ct);
            }
            hiddenForViewer = q.Hidden;
        }
        var attempts = await db.Attempts.AsNoTracking().CountAsync(a => a.QuestionId == id, ct);
        return ToItem(q, attempts, hiddenForViewer, await OwnerNamesAsync([q], ct));
    }
}
