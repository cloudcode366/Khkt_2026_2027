// Chọn kho câu cho phiên luyện tập — .trellis/tasks/11-22-question-bank-practice/design.md mục "Luyện tập".
// Hàm thuần (không đụng DB) để test trực tiếp; PracticeService lo phần đọc DB.
using System.Text.Json.Serialization;

namespace Khkt.Api.Domain;

/// <summary>Kế hoạch tuần đang hiệu lực (đã duyệt) mà bài luyện làm theo. Skill/Support null với dữ liệu cũ thiếu trường.</summary>
public sealed record PracticePlanDto(SkillCode? Skill, int Level, SupportMode? Support);

/// <summary>
/// Phiên luyện tập tuần này của học sinh.
/// <para><c>Plan</c> = kế hoạch đã duyệt (null nếu chưa có). <c>FocusSkill</c>/<c>StartLevel</c> là kỹ năng/bậc thực dùng:
/// theo kế hoạch, hoặc (chưa có kế hoạch) kỹ năng yếu nhất của điểm tuần gần nhất, bậc 1; FocusSkill null = trộn các kỹ năng.</para>
/// </summary>
public sealed record PracticeSessionDto(
    string WeekStart,
    int Assigned,
    int Completed,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.Never)] PracticePlanDto? Plan,
    SkillCode? FocusSkill,
    int StartLevel,
    List<QuestionDto> Questions);

public static class PracticeSelection
{
    /// <summary>Số câu gửi xuống máy mỗi phiên (đủ để làm offline cả tuần với kế hoạch tối đa 8–10 bài + luyện thêm).</summary>
    public const int PoolSize = 30;
    /// <summary>Tỉ lệ câu thuộc kỹ năng kế hoạch trong kho.</summary>
    public const double PlanShare = 0.7;

    public static int ClampLevel(int level) => Math.Clamp(level, 1, 3);

    /// <summary>
    /// Kho câu luyện tập.
    /// <list type="bullet">
    /// <item>Có kỹ năng trọng tâm: ~70% câu thuộc kỹ năng đó (mọi bậc, xen kẽ bậc, bắt đầu từ bậc gần <paramref name="startLevel"/>),
    /// ~30% các kỹ năng khác (xen kẽ kỹ năng). Nhóm nào thiếu câu thì lấy bù từ nhóm kia.</item>
    /// <item>Không có kỹ năng trọng tâm: xen kẽ đều các kỹ năng.</item>
    /// <item>Trong mỗi nhóm: câu chưa làm trước; hết câu chưa làm mới tới câu đã làm, câu làm lâu nhất trước.</item>
    /// </list>
    /// Thứ tự trả về là thứ tự ưu tiên (app dùng để phá hoà). <paramref name="salt"/> (mã học sinh + tuần) làm thứ tự các câu
    /// ngang nhau khác nhau giữa các em nhưng cố định trong tuần.
    /// </summary>
    public static List<QuestionDto> BuildPool(
        IEnumerable<QuestionDto> candidates,
        IReadOnlyDictionary<string, DateTimeOffset> lastAnswered,
        SkillCode? focusSkill,
        int startLevel,
        string salt,
        int size = PoolSize)
    {
        var all = candidates.DistinctBy(q => q.Id).ToList();
        if (size <= 0 || all.Count == 0) return [];
        var level = ClampLevel(startLevel);

        if (focusSkill is not { } focus) return BySkill(all, lastAnswered, level, salt).Take(size).ToList();

        var plan = ByLevel(all.Where(q => q.Skill == focus).ToList(), lastAnswered, level, salt);
        var other = BySkill(all.Where(q => q.Skill != focus).ToList(), lastAnswered, level, salt);
        var planTarget = (int)Math.Round(size * PlanShare, MidpointRounding.AwayFromZero);
        var takePlan = Math.Min(plan.Count, Math.Max(planTarget, size - other.Count));
        var takeOther = Math.Min(other.Count, size - takePlan);
        return [.. plan.Take(takePlan), .. other.Take(takeOther)];
    }

    /// <summary>Câu một kỹ năng: xen kẽ các bậc, bậc gần bậc bắt đầu trước (hoà thì bậc thấp hơn).</summary>
    private static List<QuestionDto> ByLevel(List<QuestionDto> qs, IReadOnlyDictionary<string, DateTimeOffset> last, int level, string salt) =>
        Prioritized(qs, last, salt, q => q.Level, buckets => buckets.OrderBy(l => Math.Abs(l - level)).ThenBy(l => l));

    /// <summary>Nhiều kỹ năng: xen kẽ kỹ năng theo thứ tự chuẩn; trong một kỹ năng ưu tiên bậc gần bậc bắt đầu.</summary>
    private static List<QuestionDto> BySkill(List<QuestionDto> qs, IReadOnlyDictionary<string, DateTimeOffset> last, int level, string salt) =>
        Prioritized(qs, last, salt, q => (int)q.Skill, buckets => buckets.OrderBy(s => s), q => Math.Abs(q.Level - level));

    private static List<QuestionDto> Prioritized(
        List<QuestionDto> qs,
        IReadOnlyDictionary<string, DateTimeOffset> last,
        string salt,
        Func<QuestionDto, int> bucketOf,
        Func<IEnumerable<int>, IEnumerable<int>> bucketOrder,
        Func<QuestionDto, int>? within = null)
    {
        within ??= _ => 0;
        var unanswered = qs.Where(q => !last.ContainsKey(q.Id))
            .OrderBy(within).ThenBy(q => StableHash(salt, q.Id)).ThenBy(q => q.Id, StringComparer.Ordinal);
        var answered = qs.Where(q => last.ContainsKey(q.Id))
            .OrderBy(q => last[q.Id]).ThenBy(within).ThenBy(q => q.Id, StringComparer.Ordinal);
        return [.. Interleave(unanswered, bucketOf, bucketOrder), .. Interleave(answered, bucketOf, bucketOrder)];
    }

    /// <summary>Lấy lần lượt một câu từ mỗi nhóm (giữ thứ tự trong nhóm).</summary>
    private static IEnumerable<QuestionDto> Interleave(IEnumerable<QuestionDto> ordered, Func<QuestionDto, int> bucketOf, Func<IEnumerable<int>, IEnumerable<int>> bucketOrder)
    {
        var groups = ordered.GroupBy(bucketOf).ToDictionary(g => g.Key, g => new Queue<QuestionDto>(g));
        var keys = bucketOrder(groups.Keys).ToList();
        while (keys.Count > 0)
        {
            foreach (var k in keys.ToList())
            {
                yield return groups[k].Dequeue();
                if (groups[k].Count == 0) keys.Remove(k);
            }
        }
    }

    /// <summary>FNV-1a 32-bit — ổn định giữa các lần chạy (khác string.GetHashCode).</summary>
    private static uint StableHash(string salt, string id)
    {
        var h = 2166136261u;
        foreach (var c in salt + "|" + id)
        {
            h ^= c;
            h *= 16777619u;
        }
        return h;
    }
}
