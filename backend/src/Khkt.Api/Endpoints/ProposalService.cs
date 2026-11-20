using Khkt.Api.Data;
using Khkt.Api.Domain;
using Microsoft.EntityFrameworkCore;

namespace Khkt.Api.Endpoints;

/// <summary>
/// Body của ProposalAction (TS): { decision: 'ACCEPTED' } | { decision: 'EDITED', editedBody, editedPlan? } | { decision: 'REJECTED', rejectReason? }.
/// <c>editedPlan</c> chỉ dùng cho kế hoạch tuần (WEEKLY_PLAN): số bài, bậc, cách hỗ trợ giáo viên chỉnh.
/// </summary>
public sealed record DecisionRequest(ProposalDecision Decision, string? EditedBody, string? RejectReason, EditedPlan? EditedPlan = null);

public sealed class ProposalService(AppDbContext db, AccessService access, WeekClock clock)
{
    /// <summary>Độ dài tối đa của nội dung giáo viên nhập (bản chỉnh sửa, lý do không áp dụng). Web dùng cùng giới hạn.</summary>
    public const int MaxTextLength = 2000;
    /// <summary>Số bài tối đa của kế hoạch tuần giáo viên nhập. Web dùng cùng giới hạn.</summary>
    public const int MaxPlanCount = 50;

    private static bool IsApproved(ProposalEntity p) => p.Decision is ProposalDecision.ACCEPTED or ProposalDecision.EDITED;

    /// <summary>Đề xuất liên quan tới học sinh của lớp. Ban giám hiệu chỉ thấy đề xuất đã duyệt (ACCEPTED / EDITED).</summary>
    public async Task<List<ProposalDto>> ListAsync(UserEntity actor, string classId, CancellationToken ct)
    {
        var cls = await access.RequireClass(actor, classId, ct);
        var all = await db.Proposals.AsNoTracking().ToListAsync(ct);
        return all
            .Where(p => p.StudentIds.Any(cls.StudentIds.Contains))
            .Where(p => actor.Role == Role.TEACHER || IsApproved(p))
            .OrderBy(p => p.CreatedAt)
            .Select(p => p.ToDto())
            .ToList();
    }

    /// <summary>Giáo viên Đồng ý / Chỉnh sửa / Không áp dụng. Chỉ xử lý được khi còn PENDING.</summary>
    public async Task<ProposalDto> DecideAsync(UserEntity actor, string proposalId, DecisionRequest body, CancellationToken ct)
    {
        AccessService.RequireRole(actor, Role.TEACHER);
        var p = await db.Proposals.FirstOrDefaultAsync(x => x.Id == proposalId, ct) ?? throw ApiException.NotFound("Không tìm thấy đề xuất.");
        var visible = false;
        foreach (var sid in p.StudentIds) visible |= await access.StaffCanSeeStudent(actor, sid, ct);
        if (!visible) throw ApiException.Forbidden();
        if (p.Decision != ProposalDecision.PENDING) throw ApiException.Conflict("Đề xuất này đã được xử lý.");

        switch (body.Decision)
        {
            case ProposalDecision.ACCEPTED:
                break;
            case ProposalDecision.EDITED:
                var edited = body.EditedBody?.Trim();
                if (string.IsNullOrEmpty(edited)) throw ApiException.BadRequest("Nội dung chỉnh sửa không được để trống.");
                if (edited.Length > MaxTextLength) throw ApiException.BadRequest($"Nội dung chỉnh sửa quá dài (tối đa {MaxTextLength} ký tự).");
                if (body.EditedPlan is { } plan)
                {
                    if (p.Kind != ProposalKind.WEEKLY_PLAN) throw ApiException.BadRequest("Chỉ kế hoạch tuần mới chỉnh được số bài.");
                    if (plan.Count is < 1 or > MaxPlanCount) throw ApiException.BadRequest($"Số bài phải từ 1 đến {MaxPlanCount}.");
                    if (plan.Level is not (null or 1 or 2 or 3)) throw ApiException.BadRequest("Bậc độ khó phải là 1, 2 hoặc 3.");
                    p.Data = (p.Data ?? new ProposalData()) with { Edited = plan };
                }
                p.EditedBody = edited;
                break;
            case ProposalDecision.REJECTED:
                var reason = body.RejectReason?.Trim();
                if (reason?.Length > MaxTextLength) throw ApiException.BadRequest($"Lý do quá dài (tối đa {MaxTextLength} ký tự).");
                p.RejectReason = string.IsNullOrEmpty(reason) ? null : reason;
                break;
            default:
                throw ApiException.BadRequest("Quyết định không hợp lệ.");
        }
        p.Decision = body.Decision;
        p.DecidedBy = actor.Id;
        p.DecidedAt = clock.Now;
        await db.SaveChangesAsync(ct);
        return p.ToDto();
    }
}
