using System.Text.Json;
using Khkt.Api.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Khkt.Api.Data;

public sealed class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<UserEntity> Users => Set<UserEntity>();
    public DbSet<ClassEntity> Classes => Set<ClassEntity>();
    public DbSet<QuestionEntity> Questions => Set<QuestionEntity>();
    public DbSet<QuestionHideEntity> QuestionHides => Set<QuestionHideEntity>();
    public DbSet<AssessmentEntity> Assessments => Set<AssessmentEntity>();
    public DbSet<AttemptEntity> Attempts => Set<AttemptEntity>();
    public DbSet<WeeklySnapshotEntity> Snapshots => Set<WeeklySnapshotEntity>();
    public DbSet<WeekProgressEntity> WeekProgress => Set<WeekProgressEntity>();
    public DbSet<StatusOverrideEntity> StatusOverrides => Set<StatusOverrideEntity>();
    public DbSet<ProposalEntity> Proposals => Set<ProposalEntity>();
    public DbSet<GradingCacheEntity> GradingCache => Set<GradingCacheEntity>();
    public DbSet<WeeklyCloseEntity> WeeklyCloses => Set<WeeklyCloseEntity>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<UserEntity>(e =>
        {
            e.ToTable("users");
            e.HasKey(x => x.Id);
            e.HasIndex(x => x.Username).IsUnique();
            e.Property(x => x.Role).HasConversion<string>();
            e.Property(x => x.ClassIds).HasJson();
        });
        b.Entity<ClassEntity>(e =>
        {
            e.ToTable("classes");
            e.HasKey(x => x.Id);
            e.Property(x => x.StudentIds).HasJson();
        });
        b.Entity<QuestionEntity>(e =>
        {
            e.ToTable("questions");
            e.HasKey(x => x.Id);
            e.HasIndex(x => x.OwnerTeacherId);
            e.Property(x => x.Data).HasJson();
        });
        b.Entity<QuestionHideEntity>(e =>
        {
            e.ToTable("question_hides");
            e.HasKey(x => new { x.TeacherId, x.QuestionId });
            e.HasIndex(x => x.QuestionId);
        });
        b.Entity<AssessmentEntity>(e =>
        {
            e.ToTable("assessments");
            e.HasKey(x => x.Id);
            e.Property(x => x.QuestionIds).HasJson();
        });
        b.Entity<AttemptEntity>(e =>
        {
            e.ToTable("attempts");
            e.HasKey(x => x.Id);
            e.HasIndex(x => x.StudentId);
            e.HasIndex(x => x.GradingStatus);
            e.Property(x => x.Answer).HasJson();
            e.Property(x => x.Rubric).HasJson();
            e.Property(x => x.ErrorCodes).HasJson();
            e.Property(x => x.GradingNotes).HasJson();
            e.Property(x => x.Result).HasConversion<string>();
            e.Property(x => x.GradingStatus).HasConversion<string>();
        });
        b.Entity<WeeklySnapshotEntity>(e =>
        {
            e.ToTable("weekly_snapshots");
            e.HasKey(x => new { x.StudentId, x.WeekStart });
            e.Property(x => x.Scores).HasJson();
        });
        b.Entity<WeekProgressEntity>(e =>
        {
            e.ToTable("week_progress");
            e.HasKey(x => new { x.StudentId, x.WeekStart });
        });
        b.Entity<StatusOverrideEntity>(e =>
        {
            e.ToTable("status_overrides");
            e.HasKey(x => x.StudentId);
            e.Property(x => x.Color).HasConversion<string>();
        });
        b.Entity<ProposalEntity>(e =>
        {
            e.ToTable("proposals");
            e.HasKey(x => x.Id);
            e.Property(x => x.Kind).HasConversion<string>();
            e.Property(x => x.Decision).HasConversion<string>();
            e.Property(x => x.StudentIds).HasJson();
            e.Property(x => x.Data).HasJson();
            e.Ignore(x => x.EffectiveWeek);
        });
        b.Entity<WeeklyCloseEntity>(e =>
        {
            e.ToTable("weekly_closes");
            e.HasKey(x => new { x.ClassId, x.WeekStart });
        });
        b.Entity<GradingCacheEntity>(e =>
        {
            e.ToTable("grading_cache");
            e.HasKey(x => x.Hash);
            e.Property(x => x.Rubric).HasJson();
            e.Property(x => x.ErrorCodes).HasJson();
            e.Property(x => x.Notes).HasJson();
            e.Property(x => x.Status).HasConversion<string>();
        });
    }
}

internal static class JsonColumn
{
    /// <summary>Lưu giá trị phức tạp thành cột text JSON (chạy được cả Postgres lẫn InMemory khi test).</summary>
    public static PropertyBuilder<T> HasJson<T>(this PropertyBuilder<T> p)
    {
        p.HasConversion(
            v => JsonSerializer.Serialize(v, JsonDefaults.Options),
            s => JsonSerializer.Deserialize<T>(s, JsonDefaults.Options)!,
            new ValueComparer<T>(
                (a, c) => JsonSerializer.Serialize(a, JsonDefaults.Options) == JsonSerializer.Serialize(c, JsonDefaults.Options),
                v => JsonSerializer.Serialize(v, JsonDefaults.Options).GetHashCode(),
                v => JsonSerializer.Deserialize<T>(JsonSerializer.Serialize(v, JsonDefaults.Options), JsonDefaults.Options)!));
        return p;
    }
}
