// Xếp màu và xu hướng học sinh — docs/de-xuat-xep-mau-hoc-sinh.md (đã chốt 17/11/2026).
// CHÉP ĐÚNG logic apps/web/src/domain/status.ts. Sửa một bên thì sửa cả bên kia.
namespace Khkt.Api.Domain;

public static class StatusRules
{
    /// <summary>Kỹ năng yếu khi điểm &lt; 50 (đúng 50 thì không yếu).</summary>
    public const int WeakSkillBelow = 50;
    /// <summary>Mũi tên ↑/↓ khi thay đổi từ 5 điểm trở lên.</summary>
    public const double TrendDelta = 5;
    /// <summary>Giảm mạnh (🔴) khi điểm trung bình giảm từ 10 điểm trở lên.</summary>
    public const double StrongDrop = 10;
    /// <summary>🟡 khi làm chưa được tỷ lệ này số bài được giao.</summary>
    public const double MinCompletionRatio = 0.5;

    /// <summary>Điểm trung bình các kỹ năng đã có điểm, làm tròn số nguyên (như bảng ví dụ).</summary>
    public static double? AverageScore(IReadOnlyDictionary<SkillCode, int?> scores)
    {
        var values = Skills.All.Select(s => scores.GetValueOrDefault(s)).Where(v => v.HasValue).Select(v => v!.Value).ToList();
        if (values.Count == 0) return null;
        return Rubric.JsRound(values.Sum() / (double)values.Count);
    }

    /// <summary>↑ tăng ≥ 5, ↓ giảm ≥ 5, còn lại →; null khi chưa có tuần trước.</summary>
    public static Trend? TrendOf(double? current, double? previous)
    {
        if (current is null || previous is null) return null;
        var delta = current.Value - previous.Value;
        if (delta >= TrendDelta) return Trend.UP;
        if (delta <= -TrendDelta) return Trend.DOWN;
        return Trend.FLAT;
    }

    private static double? SnapshotAverage(WeeklySnapshotDto? s) => s is null ? null : s.Average ?? AverageScore(s.Scores);

    /// <summary>Lịch sử sắp từ mới nhất đến cũ nhất.</summary>
    public static List<WeeklySnapshotDto> SortHistoryDesc(IEnumerable<WeeklySnapshotDto> history) =>
        history.OrderByDescending(h => h.WeekStart, StringComparer.Ordinal).ToList();

    public static List<(SkillCode Skill, int Score)> WeakSkills(IReadOnlyDictionary<SkillCode, int?> scores) =>
        Skills.All
            .Select(s => (Skill: s, Score: scores.GetValueOrDefault(s)))
            .Where(x => x.Score.HasValue && x.Score.Value < WeakSkillBelow)
            .Select(x => (x.Skill, x.Score!.Value))
            .ToList();

    /// <summary>Xu hướng từng kỹ năng (tuần này so với tuần trước).</summary>
    public static Dictionary<SkillCode, Trend?> SkillTrends(IEnumerable<WeeklySnapshotDto> history)
    {
        var desc = SortHistoryDesc(history);
        var cur = desc.ElementAtOrDefault(0);
        var prev = desc.ElementAtOrDefault(1);
        return Skills.All.ToDictionary(s => s, s => TrendOf(cur?.Scores.GetValueOrDefault(s), prev?.Scores.GetValueOrDefault(s)));
    }

    /// <summary>
    /// "Kỹ năng yếu không tăng 2 tuần liền": đã yếu từ tuần trước, và cả 2 lần so sánh gần nhất đều không ↑.
    /// Thiếu dữ liệu 3 tuần thì chưa kết luận → không tính 🔴 theo điều kiện này.
    /// </summary>
    private static bool WeakSkillStuck(SkillCode skill, List<WeeklySnapshotDto> desc)
    {
        var c = desc.ElementAtOrDefault(0)?.Scores.GetValueOrDefault(skill);
        var p = desc.ElementAtOrDefault(1)?.Scores.GetValueOrDefault(skill);
        var p2 = desc.ElementAtOrDefault(2)?.Scores.GetValueOrDefault(skill);
        if (c is null || p is null || p2 is null) return false;
        if (p >= WeakSkillBelow) return false; // mới yếu tuần này
        return TrendOf(c, p) != Trend.UP && TrendOf(p, p2) != Trend.UP;
    }

    /// <summary>Xếp màu theo quy tắc mục 2, xét từ trên xuống: ⚪ → 🔴 → 🟡 → 🟢. Luôn trả về 1 dòng lý do.</summary>
    public static StudentStatusDto Compute(string studentId, IEnumerable<WeeklySnapshotDto> history, int? assigned = null, int? completed = null)
    {
        var desc = SortHistoryDesc(history);
        var cur = desc.ElementAtOrDefault(0);
        var prev = desc.ElementAtOrDefault(1);
        var average = SnapshotAverage(cur);
        var prevAverage = SnapshotAverage(prev);
        var trend = TrendOf(average, prevAverage);

        StudentStatusDto Make(StatusColor color, string reason, Trend? t) =>
            new() { StudentId = studentId, Color = color, Reason = reason, Trend = t, Average = average };

        if (cur is null || average is null) return Make(StatusColor.NO_DATA, "Chưa làm bài đánh giá đầu vào", null);

        var weak = WeakSkills(cur.Scores);
        double? delta = prevAverage is null ? null : average - prevAverage;

        // 🔴 Cần hỗ trợ
        if (weak.Count >= 2) return Make(StatusColor.RED, $"{weak.Count} kỹ năng dưới {WeakSkillBelow}", trend);
        if (weak.Count == 1 && WeakSkillStuck(weak[0].Skill, desc))
            return Make(StatusColor.RED, $"{Skills.Labels[weak[0].Skill]} {weak[0].Score}, không tăng 2 tuần liền", trend);
        if (delta is not null && delta <= -StrongDrop)
            return Make(StatusColor.RED, $"Điểm trung bình giảm {Fmt(-delta.Value)} điểm", trend);

        // 🟡 Cần theo dõi
        if (weak.Count == 1)
        {
            var (skill, score) = weak[0];
            var prevScore = prev?.Scores.GetValueOrDefault(skill);
            string note;
            if (TrendOf(score, prevScore) == Trend.UP) note = "nhưng đang tăng";
            else if (prevScore is null || prevScore >= WeakSkillBelow) note = "mới yếu tuần này";
            else note = "cần theo dõi thêm";
            return Make(StatusColor.YELLOW, $"{Skills.Labels[skill]} {score}, {note}", trend);
        }
        if (delta is not null && delta <= -TrendDelta)
            return Make(StatusColor.YELLOW, $"Điểm trung bình giảm {Fmt(-delta.Value)} điểm", trend);
        if (assigned is > 0 && completed is not null && completed < assigned * MinCompletionRatio)
            return Make(StatusColor.YELLOW, $"Mới làm {completed}/{assigned} bài được giao tuần này", trend);

        // 🟢 Học tốt
        return Make(StatusColor.GREEN, trend == Trend.UP ? "Không có kỹ năng yếu, đang tăng" : "Không có kỹ năng yếu", trend);
    }

    /// <summary>Định dạng số như template string của JS (9 → "9", 9.5 → "9.5").</summary>
    private static string Fmt(double x) => x.ToString("0.##", System.Globalization.CultureInfo.InvariantCulture);

    public static StatusColor EffectiveColor(StudentStatusDto s) => s.OverriddenByTeacher?.Color ?? s.Color;

    private static readonly Dictionary<StatusColor, int> ColorOrder = new()
    {
        [StatusColor.RED] = 0, [StatusColor.YELLOW] = 1, [StatusColor.GREEN] = 2, [StatusColor.NO_DATA] = 3,
    };

    /// <summary>Sắp 🔴 → 🟡 → 🟢 → ⚪; cùng màu thì điểm trung bình thấp lên trước.</summary>
    public static int Compare(StudentStatusDto a, StudentStatusDto b)
    {
        var byColor = ColorOrder[EffectiveColor(a)] - ColorOrder[EffectiveColor(b)];
        if (byColor != 0) return byColor;
        return (a.Average ?? double.PositiveInfinity).CompareTo(b.Average ?? double.PositiveInfinity);
    }
}
