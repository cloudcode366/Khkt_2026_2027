using System.Security.Claims;
using Khkt.Api.Audio;
using Khkt.Api.Auth;
using Khkt.Api.Data;
using Khkt.Api.Domain;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Khkt.Api.Endpoints;

public sealed record AssessmentDto(string Id, string Title, List<QuestionDto> Questions);
public sealed record BatchRequest(List<AttemptDto>? Attempts);
public sealed record BatchResponse(List<IngestResult> Results);

/// <summary>Toàn bộ REST API. Danh sách endpoint xem backend/README.md.</summary>
public static class ApiEndpoints
{
    public static void MapApi(this WebApplication app)
    {
        app.MapGet("/health", () => Results.Ok(new { status = "ok" })).AllowAnonymous();

        var api = app.MapGroup("/api").RequireAuthorization();

        // ---------------- Xác thực ----------------
        api.MapPost("/auth/login", (LoginRequest body, HttpContext http, AuthService auth, CancellationToken ct) =>
                auth.LoginAsync(body, LoginThrottle.ClientIp(http), ct))
            .AllowAnonymous();
        api.MapPost("/auth/change-password", async (ChangePasswordRequest body, ClaimsPrincipal p, AccessService access, AuthService auth, CancellationToken ct) =>
            await auth.ChangePasswordAsync(await access.RequireUser(p, ct), body, ct));
        api.MapGet("/auth/me", async (ClaimsPrincipal p, AccessService access, CancellationToken ct) =>
            (await access.RequireUser(p, ct)).ToDto());
        api.MapGet("/users/{id}", async (string id, ClaimsPrincipal p, AccessService access, AppDbContext db, CancellationToken ct) =>
        {
            var actor = await access.RequireUser(p, ct);
            if (actor.Id != id && !await access.StaffCanSeeStudent(actor, id, ct)) throw ApiException.Forbidden();
            var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == id, ct) ?? throw ApiException.NotFound("Không tìm thấy người dùng.");
            return user.ToDto();
        });

        // ---------------- Học sinh ----------------
        api.MapGet("/assessments/placement", async (ClaimsPrincipal p, AccessService access, IConfiguration config, AppDbContext db, CancellationToken ct) =>
        {
            var actor = await access.RequireUser(p, ct);
            var id = config["Assessment:PlacementId"] ?? "placement-nha-tran-v1";
            var a = await db.Assessments.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw ApiException.NotFound("Chưa có bài đánh giá đầu vào.");
            var qs = await db.Questions.AsNoTracking().Where(q => a.QuestionIds.Contains(q.Id)).ToDictionaryAsync(q => q.Id, q => q.Data, ct);
            // Học sinh không cần ý chính / đáp án mẫu / ghi chú người chấm của câu viết, nói (server chấm) → không gửi xuống máy.
            // Đáp án MCQ/ORDER vẫn gửi vì app chấm ngay trên máy khi offline (design.md).
            var forStudent = actor.Role == Role.STUDENT;
            return new AssessmentDto(a.Id, a.Title, a.QuestionIds.Where(qs.ContainsKey)
                .Select(qid => forStudent ? qs[qid] with { KeyPoints = null, SampleAnswer = null, GraderNote = null } : qs[qid])
                .ToList());
        });

        api.MapGet("/practice/session", async (ClaimsPrincipal p, AccessService access, PracticeService svc, CancellationToken ct) =>
            await svc.GetSessionAsync(await access.RequireUser(p, ct), ct));

        api.MapPost("/attempts", async (AttemptDto body, ClaimsPrincipal p, AccessService access, AttemptService svc, CancellationToken ct) =>
        {
            var r = (await svc.IngestAsync(await access.RequireUser(p, ct), [body], ct))[0];
            return r.Status == IngestStatus.REJECTED
                ? Results.Problem(detail: r.Error, statusCode: StatusCodes.Status400BadRequest, title: "Bài làm không hợp lệ")
                : Results.Ok(r);
        });
        api.MapPost("/attempts/batch", async (BatchRequest body, ClaimsPrincipal p, AccessService access, AttemptService svc, CancellationToken ct) =>
            new BatchResponse(await svc.IngestAsync(await access.RequireUser(p, ct), body.Attempts ?? [], ct)));

        api.MapGet("/attempts/grading-updates", async ([FromQuery] string? ids, ClaimsPrincipal p, AccessService access, AttemptService svc, CancellationToken ct) =>
        {
            var list = (ids ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).Distinct().ToList();
            return await svc.GetGradingUpdatesAsync(await access.RequireUser(p, ct), list, ct);
        });

        api.MapPost("/attempts/{id}/audio", async (string id, IFormFile file, ClaimsPrincipal p, AccessService access, AttemptService svc, CancellationToken ct) =>
            await svc.SaveAudioAsync(await access.RequireUser(p, ct), id, file, ct))
            .DisableAntiforgery();

        api.MapGet("/attempts/{id}/audio", async (string id, ClaimsPrincipal p, AccessService access, AppDbContext db, AudioStorage audio, CancellationToken ct) =>
        {
            var actor = await access.RequireUser(p, ct);
            var a = await db.Attempts.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw ApiException.NotFound("Không tìm thấy bài làm.");
            await access.RequireCanSeeStudent(actor, a.StudentId, ct);
            if (a.AudioPath is null || !audio.Exists(a.AudioPath)) throw ApiException.NotFound("Không còn file ghi âm (đã quá 30 ngày hoặc chưa gửi).");
            var type = AudioStorage.ContentTypes.GetValueOrDefault(Path.GetExtension(a.AudioPath), "application/octet-stream");
            return Results.Stream(audio.OpenRead(a.AudioPath), type, enableRangeProcessing: true);
        });

        api.MapGet("/students/{id}/snapshots/latest", async (string id, ClaimsPrincipal p, AccessService access, AppDbContext db, WeekClock clock, CancellationToken ct) =>
        {
            await access.RequireCanSeeStudent(await access.RequireUser(p, ct), id, ct);
            var week = clock.CurrentWeek;
            var list = await db.Snapshots.AsNoTracking().Where(s => s.StudentId == id).ToListAsync(ct);
            var latest = list.Where(s => string.CompareOrdinal(s.WeekStart, week) <= 0).OrderByDescending(s => s.WeekStart, StringComparer.Ordinal).FirstOrDefault();
            // Chưa có điểm → trả JSON null (đúng kiểu WeeklySnapshot | null).
            return latest is null ? Results.Text("null", "application/json") : Results.Json(latest.ToDto(), JsonDefaults.Options);
        });

        // ---------------- Giáo viên / Ban giám hiệu ----------------
        api.MapGet("/classes", async (ClaimsPrincipal p, AccessService access, ClassService svc, CancellationToken ct) =>
            await svc.ListClassesAsync(await access.RequireUser(p, ct), ct));
        api.MapGet("/classes/{id}/dashboard", async (string id, ClaimsPrincipal p, AccessService access, ClassService svc, CancellationToken ct) =>
            await svc.GetDashboardAsync(await access.RequireUser(p, ct), id, ct));
        api.MapPost("/classes/{id}/reevaluate", async (string id, ClaimsPrincipal p, AccessService access, ClassService svc, CancellationToken ct) =>
            await svc.ReevaluateAsync(await access.RequireUser(p, ct), id, ct));
        api.MapGet("/classes/{id}/reviews", async (string id, ClaimsPrincipal p, AccessService access, ClassService svc, CancellationToken ct) =>
            await svc.ListPendingReviewsAsync(await access.RequireUser(p, ct), id, ct));
        api.MapGet("/classes/{id}/proposals", async (string id, ClaimsPrincipal p, AccessService access, ProposalService svc, CancellationToken ct) =>
            await svc.ListAsync(await access.RequireUser(p, ct), id, ct));

        api.MapGet("/students/{id}/detail", async (string id, ClaimsPrincipal p, AccessService access, ClassService svc, CancellationToken ct) =>
            await svc.GetStudentDetailAsync(await access.RequireUser(p, ct), id, ct));
        api.MapPut("/students/{id}/status-override", async (string id, OverrideRequest body, ClaimsPrincipal p, AccessService access, ClassService svc, CancellationToken ct) =>
        {
            await svc.OverrideStatusAsync(await access.RequireUser(p, ct), id, body, ct);
            return Results.NoContent();
        });
        api.MapDelete("/students/{id}/status-override", async (string id, ClaimsPrincipal p, AccessService access, ClassService svc, CancellationToken ct) =>
        {
            await svc.ClearOverrideAsync(await access.RequireUser(p, ct), id, ct);
            return Results.NoContent();
        });

        api.MapPut("/attempts/{id}/review", async (string id, ReviewRequest body, ClaimsPrincipal p, AccessService access, AttemptService svc, CancellationToken ct) =>
            await svc.SaveReviewAsync(await access.RequireUser(p, ct), id, body, access, ct));

        api.MapPost("/proposals/{id}/decision", async (string id, DecisionRequest body, ClaimsPrincipal p, AccessService access, ProposalService svc, CancellationToken ct) =>
            await svc.DecideAsync(await access.RequireUser(p, ct), id, body, ct));

        // ---------------- Ngân hàng câu hỏi (GV, BGH) ----------------
        api.MapGet("/questions", async ([FromQuery] string? topic, [FromQuery] SkillCode? skill, [FromQuery] int? level, [FromQuery] QuestionType? type,
                [FromQuery] bool? includeHidden, [FromQuery] string? scope, [FromQuery] string? ownerId,
                ClaimsPrincipal p, AccessService access, QuestionBankService svc, CancellationToken ct) =>
            await svc.ListAsync(await access.RequireUser(p, ct),
                new QuestionFilter(topic, skill, level, type, includeHidden ?? false, QuestionFilter.ParseScope(scope), ownerId), ct));
        api.MapGet("/questions/topics", async (ClaimsPrincipal p, AccessService access, QuestionBankService svc, CancellationToken ct) =>
            await svc.TopicsAsync(await access.RequireUser(p, ct), ct));
        api.MapPost("/questions/import", async (ImportRequest body, ClaimsPrincipal p, AccessService access, QuestionBankService svc, CancellationToken ct) =>
            await svc.ImportAsync(await access.RequireUser(p, ct), body, ct));
        api.MapPut("/questions/{id}/hidden", async (string id, HiddenRequest body, ClaimsPrincipal p, AccessService access, QuestionBankService svc, CancellationToken ct) =>
            await svc.SetHiddenAsync(await access.RequireUser(p, ct), id, body, ct));

        // ---------------- Quản lý tài khoản, lớp ----------------
        api.MapGet("/classes/{id}/students", async (string id, ClaimsPrincipal p, AccessService access, AccountService svc, CancellationToken ct) =>
            await svc.ListStudentsAsync(await access.RequireUser(p, ct), id, ct));
        api.MapPost("/classes/{id}/students", async (string id, AddStudentsRequest body, ClaimsPrincipal p, AccessService access, AccountService svc, CancellationToken ct) =>
            await svc.AddStudentsAsync(await access.RequireUser(p, ct), id, body, ct));
        api.MapDelete("/classes/{id}/students/{studentId}", async (string id, string studentId, ClaimsPrincipal p, AccessService access, AccountService svc, CancellationToken ct) =>
        {
            await svc.RemoveStudentAsync(await access.RequireUser(p, ct), id, studentId, ct);
            return Results.NoContent();
        });
        api.MapPost("/users/{id}/reset-password", async (string id, ClaimsPrincipal p, AccessService access, AccountService svc, CancellationToken ct) =>
            await svc.ResetPasswordAsync(await access.RequireUser(p, ct), id, ct));

        api.MapGet("/admin/teachers", async (ClaimsPrincipal p, AccessService access, AccountService svc, CancellationToken ct) =>
            await svc.ListTeachersAsync(await access.RequireUser(p, ct), ct));
        api.MapPost("/admin/teachers", async (CreateTeacherRequest body, ClaimsPrincipal p, AccessService access, AccountService svc, CancellationToken ct) =>
            await svc.CreateTeacherAsync(await access.RequireUser(p, ct), body, ct));
        api.MapGet("/admin/principals", async (ClaimsPrincipal p, AccessService access, AccountService svc, CancellationToken ct) =>
            await svc.ListPrincipalsAsync(await access.RequireUser(p, ct), ct));
        api.MapPost("/admin/principals", async (CreatePrincipalRequest body, ClaimsPrincipal p, AccessService access, AccountService svc, CancellationToken ct) =>
            await svc.CreatePrincipalAsync(await access.RequireUser(p, ct), body, ct));
        api.MapPost("/classes", async (ClassRequest body, ClaimsPrincipal p, AccessService access, AccountService svc, CancellationToken ct) =>
            await svc.CreateClassAsync(await access.RequireUser(p, ct), body, ct));
        api.MapPut("/classes/{id}", async (string id, ClassRequest body, ClaimsPrincipal p, AccessService access, AccountService svc, CancellationToken ct) =>
            await svc.UpdateClassAsync(await access.RequireUser(p, ct), id, body, ct));
    }
}
