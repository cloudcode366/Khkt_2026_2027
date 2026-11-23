using Khkt.Api.Data;
using Khkt.Api.Domain;
using Microsoft.EntityFrameworkCore;

namespace Khkt.Api.Seed;

/// <summary>
/// Ngân hàng câu hỏi + bài đánh giá đầu vào (đọc từ seed.json và mọi file <c>Seed/questions/*.json</c>). Chạy mỗi lần
/// khởi động, kể cả khi tắt dữ liệu demo: chỉ thêm câu hỏi / bài đánh giá còn thiếu theo id, không ghi đè cái đã có
/// (kể cả cờ ẩn giáo viên đã đặt). Câu trong Seed/questions sai cấu trúc hoặc trùng id bị bỏ qua và ghi cảnh báo.
/// </summary>
public sealed class ContentSeeder(AppDbContext db, ILogger<ContentSeeder> log)
{
    public async Task EnsureContentAsync(CancellationToken ct = default)
    {
        var seed = DemoSeeder.Load();
        var existing = (await db.Questions.AsNoTracking().Select(q => q.Id).ToListAsync(ct)).ToHashSet(StringComparer.Ordinal);

        var candidates = new List<QuestionDto>(seed.Questions);
        var seen = seed.Questions.Select(q => q.Id).ToHashSet(StringComparer.Ordinal);
        foreach (var file in SeedQuestions.LoadAll())
        {
            foreach (var e in file.Errors) log.LogWarning("Bỏ qua câu hỏi seed sai cấu trúc: {Error}", e);
            foreach (var q in file.Questions)
            {
                if (seen.Add(q.Id)) candidates.Add(q);
                else log.LogWarning("Bỏ qua câu hỏi seed trùng id {Id} ({File}).", q.Id, file.Name);
            }
        }

        var missing = candidates.Where(q => !existing.Contains(q.Id)).ToList();
        db.Questions.AddRange(missing.Select(q => new QuestionEntity { Id = q.Id, Data = q }));

        var addPlacement = !await db.Assessments.AnyAsync(a => a.Id == seed.Placement.Id, ct);
        if (addPlacement)
            db.Assessments.Add(new AssessmentEntity { Id = seed.Placement.Id, Title = seed.Placement.Title, QuestionIds = [.. seed.Placement.QuestionIds] });

        if (missing.Count == 0 && !addPlacement) return;
        await db.SaveChangesAsync(ct);
        log.LogInformation("Đã nạp nội dung: {Questions} câu hỏi mới, bài đánh giá đầu vào {Placement}.",
            missing.Count, addPlacement ? "mới" : "đã có");
    }
}
