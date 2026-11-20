using Khkt.Api.Data;
using Khkt.Api.Domain;
using Khkt.Api.Grading;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace Khkt.Api.Realtime;

/// <summary>
/// Hub SignalR <c>/hubs/grading</c> (chỉ server → client). Token JWT gửi qua query <c>access_token</c>.
/// - Học sinh nhận <c>gradingUpdated</c> (GradingUpdate) cho bài của chính mình.
/// - Giáo viên / BGH tự vào nhóm <c>class:{classId}</c> của các lớp mình, nhận <c>attemptGraded</c>.
/// </summary>
[Authorize]
public sealed class GradingHub(AppDbContext db) : Hub
{
    public const string Path = "/hubs/grading";
    public const string GradingUpdated = "gradingUpdated";
    public const string AttemptGraded = "attemptGraded";

    public static string ClassGroup(string classId) => $"class:{classId}";

    public override async Task OnConnectedAsync()
    {
        var id = Context.User?.UserId();
        var user = id is null ? null : await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == id);
        if (user is not null && AccessService.IsStaff(user))
        {
            foreach (var classId in user.ClassIds)
                await Groups.AddToGroupAsync(Context.ConnectionId, ClassGroup(classId));
        }
        await base.OnConnectedAsync();
    }
}

/// <summary>Định danh người dùng SignalR = claim "sub" (id người dùng) để gửi bằng Clients.User(id).</summary>
public sealed class SubUserIdProvider : IUserIdProvider
{
    public string? GetUserId(HubConnectionContext connection) => connection.User?.UserId();
}

public sealed class SignalRGradingNotifier(IHubContext<GradingHub> hub) : IGradingNotifier
{
    public Task GradingUpdatedAsync(string studentId, GradingUpdateDto update, CancellationToken ct) =>
        hub.Clients.User(studentId).SendAsync(GradingHub.GradingUpdated, update, ct);

    public Task AttemptGradedAsync(IEnumerable<string> classIds, AttemptGradedEvent evt, CancellationToken ct) =>
        hub.Clients.Groups(classIds.Select(GradingHub.ClassGroup).ToList()).SendAsync(GradingHub.AttemptGraded, evt, ct);
}
