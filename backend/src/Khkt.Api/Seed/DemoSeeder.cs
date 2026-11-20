using System.Globalization;
using System.Text.Json;
using Khkt.Api.Data;
using Khkt.Api.Domain;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Khkt.Api.Seed;

/// <summary>
/// Nạp dữ liệu demo khi DB trống (bật bằng <c>Seed:Enabled=true</c>).
/// seed.json được sinh từ seed TS của 2 app (backend/tools/seed-dump): câu hỏi đánh giá đầu vào lấy của mobile,
/// điểm tuần, bài làm, đề xuất lấy của web (kèm các câu hỏi q-* mà bài làm của web tham chiếu).
/// </summary>
public sealed class DemoSeeder(AppDbContext db, IPasswordHasher<UserEntity> hasher, WeekClock clock, ILogger<DemoSeeder> log)
{
    private sealed record SeedProposal
    {
        public required string Id { get; init; }
        public ProposalKind Kind { get; init; }
        public List<string> StudentIds { get; init; } = [];
        public required string Title { get; init; }
        public required string Body { get; init; }
        public int CreatedDaysAgo { get; init; }
        public ProposalDecision Decision { get; init; }
        public string? RejectReason { get; init; }
        public string? EditedBody { get; init; }
    }

    private sealed record SeedPlacement(string Id, string Title, List<string> QuestionIds);
    private sealed record SeedProgress(int Assigned, int Completed);

    private sealed record SeedFile
    {
        public required string DefaultPassword { get; init; }
        public required string CurrentWeek { get; init; }
        public List<UserDto> Users { get; init; } = [];
        public List<ClassRoomDto> Classes { get; init; } = [];
        public required SeedPlacement Placement { get; init; }
        public List<QuestionDto> Questions { get; init; } = [];
        public List<WeeklySnapshotDto> Snapshots { get; init; } = [];
        public Dictionary<string, SeedProgress> WeekProgress { get; init; } = [];
        public List<AttemptDto> Attempts { get; init; } = [];
        public List<SeedProposal> Proposals { get; init; } = [];
    }

    public static string DefaultPassword => Load().DefaultPassword;

    private static SeedFile Load()
    {
        using var stream = typeof(DemoSeeder).Assembly.GetManifestResourceStream("Khkt.Api.Seed.seed.json")
            ?? throw new InvalidOperationException("Không tìm thấy seed.json (EmbeddedResource).");
        return JsonSerializer.Deserialize<SeedFile>(stream, JsonDefaults.Options)!;
    }

    public async Task SeedIfEmptyAsync(CancellationToken ct = default)
    {
        if (await db.Users.AnyAsync(ct)) return;
        var seed = Load();

        // Băm mật khẩu mặc định một lần (PBKDF2 chậm) rồi dùng chung cho mọi tài khoản demo.
        var users = seed.Users.Select(u => new UserEntity
        {
            Id = u.Id, Role = u.Role, FullName = u.FullName, Username = u.Username, PasswordHash = "",
            MustChangePassword = u.MustChangePassword, DateOfBirth = u.DateOfBirth, ClassIds = [.. u.ClassIds],
        }).ToList();
        var hash = hasher.HashPassword(users[0], seed.DefaultPassword);
        users.ForEach(u => u.PasswordHash = hash);
        db.Users.AddRange(users);

        db.Classes.AddRange(seed.Classes.Select(c => new ClassEntity { Id = c.Id, Name = c.Name, TeacherId = c.TeacherId, StudentIds = [.. c.StudentIds] }));
        db.Questions.AddRange(seed.Questions.Select(q => new QuestionEntity { Id = q.Id, Data = q }));
        db.Assessments.Add(new AssessmentEntity { Id = seed.Placement.Id, Title = seed.Placement.Title, QuestionIds = [.. seed.Placement.QuestionIds] });
        db.Snapshots.AddRange(seed.Snapshots.Select(s => new WeeklySnapshotEntity
        {
            StudentId = s.StudentId, WeekStart = s.WeekStart, Scores = new(s.Scores), Average = s.Average, Source = SnapshotSource.Seed,
        }));
        db.WeekProgress.AddRange(seed.WeekProgress.Select(kv => new WeekProgressEntity
        {
            StudentId = kv.Key, WeekStart = seed.CurrentWeek, Assigned = kv.Value.Assigned, Completed = kv.Value.Completed,
        }));
        db.Attempts.AddRange(seed.Attempts.Select(a => new AttemptEntity
        {
            Id = a.Id, StudentId = a.StudentId, QuestionId = a.QuestionId,
            // Bài nói mẫu không có file ghi âm thật → bỏ audioUri giả (mock://...).
            Answer = a.Answer with { AudioUri = null },
            StartedAt = a.StartedAt, SubmittedAt = a.SubmittedAt,
            SubmittedAtUtc = DateTimeOffset.Parse(a.SubmittedAt, CultureInfo.InvariantCulture).ToUniversalTime(),
            DurationMs = a.DurationMs, Correct = a.Correct, Rubric = a.Rubric, Result = a.Result,
            ErrorCodes = [.. a.ErrorCodes], GradingStatus = a.GradingStatus,
            ReceivedAt = DateTimeOffset.Parse(a.SubmittedAt, CultureInfo.InvariantCulture).ToUniversalTime(),
            Transcript = a.Answer.AudioUri is not null ? a.Answer.Text : null,
        }));
        db.Proposals.AddRange(seed.Proposals.Select(p => new ProposalEntity
        {
            Id = p.Id, Kind = p.Kind, StudentIds = [.. p.StudentIds], Title = p.Title, Body = p.Body,
            CreatedAt = clock.DaysAgoAt7(p.CreatedDaysAgo), Decision = p.Decision, RejectReason = p.RejectReason, EditedBody = p.EditedBody,
        }));

        await db.SaveChangesAsync(ct);
        log.LogInformation("Đã nạp dữ liệu demo: {Users} tài khoản, {Questions} câu hỏi, {Attempts} bài làm.",
            users.Count, seed.Questions.Count, seed.Attempts.Count);
    }
}
