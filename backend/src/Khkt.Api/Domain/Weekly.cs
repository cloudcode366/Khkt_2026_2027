// Đánh giá tuần, đếm lỗi, sinh đề xuất theo luật — .trellis/tasks/11-20-weekly-adaptive/design.md.
// Toàn bộ là hàm thuần (không đụng DB) để test trực tiếp; WeeklyService lo phần đọc/ghi.
using System.Globalization;

namespace Khkt.Api.Domain;

/// <summary>Ngưỡng của phần đánh giá tuần (cấu hình <c>Weekly:*</c>). Chờ nghiệp vụ trả lời câu 8.2 nên để chỉnh được.</summary>
public sealed class WeeklyOptions
{
    /// <summary>Bật job chốt điểm tuần mỗi sáng thứ Hai.</summary>
    public bool JobEnabled { get; set; } = true;
    /// <summary>Chu kỳ job kiểm tra đã chốt tuần trước chưa.</summary>
    public TimeSpan CheckInterval { get; set; } = TimeSpan.FromMinutes(15);
    /// <summary>
    /// Lần đầu job chạy cho một lớp (chưa có mốc chốt nào, ví dụ vừa triển khai giữa tuần): chỉ ghi mốc cho tuần trước,
    /// không chốt điểm, không sinh đề xuất. Tránh tự sinh hàng loạt đề xuất ngay khi khởi động server.
    /// </summary>
    public bool BaselineOnFirstRun { get; set; } = true;
    /// <summary>"Cùng một lỗi N lần trong tuần, cùng kỹ năng" (đã chốt: 3).</summary>
    public int SameErrorThreshold { get; set; } = 3;
    /// <summary>Số bài được giao khi em chưa có kế hoạch tuần nào được duyệt (K17).</summary>
    public int DefaultAssigned { get; set; } = 10;
    /// <summary>Nhắc đề xuất chưa xử lý quá số ngày này (đã chốt: 3).</summary>
    public int ReminderDays { get; set; } = 3;

    /// <summary>Kỹ năng dưới ngưỡng này → kế hoạch 8 bài bậc 1, và đề xuất đưa về mức hỗ trợ nhiều.</summary>
    public int WeakBelow { get; set; } = 50;
    /// <summary>Kỹ năng dưới ngưỡng này (nhưng ≥ WeakBelow) → kế hoạch 6 bài bậc 2; còn lại 5 bài bậc 3.</summary>
    public int MediumBelow { get; set; } = 70;
    public int PlanCountWeak { get; set; } = 8;
    public int PlanCountMedium { get; set; } = 6;
    public int PlanCountStrong { get; set; } = 5;

    /// <summary>Bài ôn nhóm: cùng mã lỗi ở ít nhất từng này học sinh…</summary>
    public int GroupMinStudents { get; set; } = 3;
    /// <summary>…và ít nhất tỷ lệ này của sĩ số lớp.</summary>
    public double GroupMinRatio { get; set; } = 0.2;
    /// <summary>Hạn làm bài ôn nhóm (ngày).</summary>
    public int GroupDueDays { get; set; } = 3;
}

public static class ErrorLabels
{
    /// <summary>Tên loại lỗi, khớp apps/web/src/domain/labels.ts.</summary>
    public static readonly IReadOnlyDictionary<ErrorCode, string> Names = new Dictionary<ErrorCode, string>
    {
        [ErrorCode.A1] = "Nhầm nhân vật",
        [ErrorCode.A2] = "Nhầm mốc thời gian",
        [ErrorCode.A3] = "Nhầm sự kiện hoặc địa danh",
        [ErrorCode.A4] = "Hiểu sai nội dung",
        [ErrorCode.B1] = "Chọn chi tiết phụ thay cho ý chính",
        [ErrorCode.B2] = "Nhầm nguyên nhân với diễn biến hoặc kết quả",
        [ErrorCode.B3] = "Nêu nguyên nhân chưa đủ",
        [ErrorCode.B4] = "Sai trình tự",
        [ErrorCode.C1] = "Chép nguyên văn",
        [ErrorCode.C2] = "Câu chưa hoàn chỉnh",
        [ErrorCode.C3] = "Trả lời chưa đúng trọng tâm",
        [ErrorCode.C4] = "Câu nói quá ngắn hoặc ngắt quãng",
        [ErrorCode.D1] = "Bỏ trống",
        [ErrorCode.D2] = "Trả lời quá vội",
        [ErrorCode.OTHER] = "Khác",
    };

    /// <summary>Mô tả việc học sinh làm, dùng trong câu "14/35 em … {mô tả} (lỗi A2)".</summary>
    public static readonly IReadOnlyDictionary<ErrorCode, string> Describe = new Dictionary<ErrorCode, string>
    {
        [ErrorCode.A1] = "nhầm nhân vật lịch sử",
        [ErrorCode.A2] = "nhầm mốc thời gian giữa ba lần kháng chiến",
        [ErrorCode.A3] = "nhầm sự kiện hoặc địa danh",
        [ErrorCode.A4] = "hiểu sai nội dung bài đọc",
        [ErrorCode.B1] = "chọn chi tiết phụ thay cho ý chính",
        [ErrorCode.B2] = "nhầm nguyên nhân với diễn biến hoặc kết quả",
        [ErrorCode.B3] = "nêu nguyên nhân chưa đủ",
        [ErrorCode.B4] = "xếp sai trình tự các sự kiện",
        [ErrorCode.C1] = "chép nguyên văn bài đọc thay vì tự diễn đạt",
        [ErrorCode.C2] = "viết câu chưa hoàn chỉnh",
        [ErrorCode.C3] = "trả lời chưa đúng trọng tâm câu hỏi",
        [ErrorCode.C4] = "nói câu trả lời quá ngắn",
        [ErrorCode.D1] = "bỏ trống câu trả lời",
        [ErrorCode.D2] = "trả lời quá vội",
    };

    /// <summary>Tên bài ôn nhóm gợi ý cho từng loại lỗi (chủ đề Nhà Trần).</summary>
    public static readonly IReadOnlyDictionary<ErrorCode, string> ReviewTopic = new Dictionary<ErrorCode, string>
    {
        [ErrorCode.A1] = "Các nhân vật thời Trần",
        [ErrorCode.A2] = "Trục thời gian ba lần kháng chiến",
        [ErrorCode.A3] = "Phân biệt các sự kiện và địa danh",
        [ErrorCode.A4] = "Đọc hiểu đoạn văn ngắn",
        [ErrorCode.B1] = "Tìm ý chính của đoạn văn",
        [ErrorCode.B2] = "Phân biệt nguyên nhân và kết quả",
        [ErrorCode.B3] = "Nêu đủ các nguyên nhân thắng lợi",
        [ErrorCode.B4] = "Sắp xếp các sự kiện theo thứ tự",
        [ErrorCode.C1] = "Tự diễn đạt bằng lời của em",
        [ErrorCode.C2] = "Viết câu trả lời hoàn chỉnh",
        [ErrorCode.C3] = "Trả lời đúng trọng tâm câu hỏi",
        [ErrorCode.C4] = "Luyện nói câu trả lời đầy đủ",
        [ErrorCode.D1] = "Làm đủ các câu hỏi",
        [ErrorCode.D2] = "Đọc kỹ trước khi trả lời",
    };

    /// <summary>"hỗ trợ bằng câu mẫu" — cụm dùng trong câu đề xuất.</summary>
    public static readonly IReadOnlyDictionary<SupportMode, string> SupportPhrase = new Dictionary<SupportMode, string>
    {
        [SupportMode.TEXT] = "hỗ trợ bằng lời gợi ý",
        [SupportMode.IMAGE] = "hỗ trợ bằng hình ảnh",
        [SupportMode.KEYWORD] = "hỗ trợ bằng từ khoá",
        [SupportMode.SAMPLE] = "hỗ trợ bằng câu mẫu",
        [SupportMode.SPEECH] = "hỗ trợ bằng lời nói",
    };

    public static string LowerFirst(string s) => s.Length == 0 ? s : char.ToLower(s[0], CultureInfo.GetCultureInfo("vi-VN")) + s[1..];
}

/// <summary>Một dòng của bộ đếm lỗi: trong tuần, kỹ năng <c>Skill</c> có lỗi <c>ErrorCode</c> <c>Count</c> lần.</summary>
public sealed record ErrorCount(SkillCode Skill, ErrorCode ErrorCode, int Count, bool Reached, SupportMode Support);

public static class ErrorCounter
{
    /// <summary>Thang chữ → hình ảnh → từ khoá → câu mẫu → nói: bậc = min(số lần / ngưỡng, 4).</summary>
    public static SupportMode SupportFor(int count, int threshold) =>
        (SupportMode)Math.Min(count / Math.Max(threshold, 1), (int)SupportMode.SPEECH);

    /// <summary>
    /// Đếm (kỹ năng của câu hỏi, mã lỗi) trên các bài của MỘT học sinh trong MỘT tuần. Lỗi lấy từ dữ liệu bài làm hiện tại
    /// (đã gồm phần giáo viên sửa) nên tự đúng sau khi sửa. Bỏ "Khác". Mỗi bài tính một lần cho mỗi mã.
    /// </summary>
    public static List<ErrorCount> Count(IEnumerable<AttemptDto> attempts, IReadOnlyDictionary<string, QuestionDto> questions, int threshold)
    {
        var counts = new Dictionary<(SkillCode, ErrorCode), int>();
        foreach (var a in attempts)
        {
            if (!questions.TryGetValue(a.QuestionId, out var q)) continue;
            foreach (var code in a.ErrorCodes.Distinct().Where(c => c != ErrorCode.OTHER))
                counts[(q.Skill, code)] = counts.GetValueOrDefault((q.Skill, code)) + 1;
        }
        return counts
            .Select(kv => new ErrorCount(kv.Key.Item1, kv.Key.Item2, kv.Value, kv.Value >= threshold, SupportFor(kv.Value, threshold)))
            .OrderByDescending(e => e.Count).ThenBy(e => e.Skill).ThenBy(e => e.ErrorCode)
            .ToList();
    }
}

public static class WeeklyScoring
{
    /// <summary>
    /// Điểm tuần = ALS trên các bài có kết quả nộp trong tuần. Kỹ năng không có bài nào trong tuần thì lấy điểm của
    /// tuần gần nhất trước đó. Không có gì cả → null.
    /// </summary>
    public static Dictionary<SkillCode, int?>? Score(
        ISkillScorer scorer,
        IEnumerable<AttemptDto> weekAttempts,
        IReadOnlyDictionary<string, QuestionDto> questions,
        IReadOnlyDictionary<SkillCode, int?>? previous)
    {
        var scores = scorer.Score(weekAttempts, questions);
        foreach (var s in Skills.All)
            if (scores.GetValueOrDefault(s) is null && previous?.GetValueOrDefault(s) is { } carried) scores[s] = carried;
        return scores.Values.All(v => v is null) ? null : scores;
    }
}

/// <summary>Dữ liệu của một học sinh để sinh đề xuất.</summary>
public sealed record StudentWeekInput
{
    public required string StudentId { get; init; }
    public required string FullName { get; init; }
    /// <summary>Điểm tuần mới nhất (≤ tuần áp dụng). null = chưa có dữ liệu → không đề xuất gì.</summary>
    public WeeklySnapshotDto? Latest { get; init; }
    /// <summary>Bộ đếm lỗi của tuần làm căn cứ.</summary>
    public List<ErrorCount> Errors { get; init; } = [];
    /// <summary>Số bài đúng (PASS) / số bài có kết quả theo kỹ năng chính, trong tuần làm căn cứ.</summary>
    public Dictionary<SkillCode, (int Correct, int Total)> SkillResults { get; init; } = [];
    /// <summary>Màu hiệu lực (đã tính màu GV đổi) của tuần làm căn cứ và tuần trước đó.</summary>
    public StudentStatusDto? Status { get; init; }
    public StatusColor? Color { get; init; }
    public StatusColor? PreviousColor { get; init; }
}

/// <summary>Đề xuất đã có (để chống trùng và ghi chú "đã đề xuất tuần trước").</summary>
public sealed record ExistingProposal(ProposalKind Kind, IReadOnlyList<string> StudentIds, string Week, ProposalDecision Decision, ProposalData? Data);

public sealed record ProposalContext
{
    public required string ClassName { get; init; }
    public required int ClassSize { get; init; }
    /// <summary>Tuần áp dụng đề xuất.</summary>
    public required string TargetWeek { get; init; }
    /// <summary>Tuần lấy số liệu (lỗi, số bài đúng, màu). Bằng TargetWeek khi giáo viên bấm "Đánh giá lại".</summary>
    public required string EvidenceWeek { get; init; }
    public List<StudentWeekInput> Students { get; init; } = [];
    public List<ExistingProposal> Existing { get; init; } = [];
}

public sealed record NewProposal(ProposalKind Kind, List<string> StudentIds, string Title, string Body, ProposalData Data);

/// <summary>Luật sinh đề xuất mức 3 (không dùng AI) — design.md mục 3.</summary>
public static class ProposalRules
{
    public const string RepeatedNote = "Đã đề xuất tuần trước, giáo viên chưa áp dụng.";

    /// <summary>Tên gọi ngắn (chữ cuối của họ tên): "Trần Thị Bình" → "Bình".</summary>
    public static string ShortName(string fullName)
    {
        var parts = fullName.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        return parts.Length == 0 ? fullName : parts[^1];
    }

    /// <summary>Kỹ năng điểm thấp nhất (bằng nhau thì theo thứ tự 6 kỹ năng).</summary>
    public static (SkillCode Skill, int Score)? Weakest(IReadOnlyDictionary<SkillCode, int?> scores)
    {
        (SkillCode, int)? best = null;
        foreach (var s in Skills.All)
            if (scores.GetValueOrDefault(s) is { } v && (best is null || v < best.Value.Item2)) best = (s, v);
        return best;
    }

    /// <summary>Khoá chống trùng: cùng loại + cùng học sinh + cùng tuần; bài ôn nhóm thì cùng mã lỗi + cùng tuần.</summary>
    private static string Key(ProposalKind kind, IEnumerable<string> studentIds, string week, ProposalData? data) =>
        kind == ProposalKind.GROUP_REVIEW && data?.ErrorCode is { } code
            ? $"{kind}|{week}|err:{code}"
            : $"{kind}|{week}|{string.Join(',', studentIds.Order(StringComparer.Ordinal))}";

    public static List<NewProposal> Generate(ProposalContext ctx, WeeklyOptions o)
    {
        var result = new List<NewProposal>();
        var seen = ctx.Existing.Select(e => Key(e.Kind, e.StudentIds, e.Week, e.Data)).ToHashSet();
        void Add(NewProposal p)
        {
            if (seen.Add(Key(p.Kind, p.StudentIds, ctx.TargetWeek, p.Data))) result.Add(p);
        }

        var evidence = ctx.EvidenceWeek == ctx.TargetWeek ? "tuần này" : "tuần trước";
        var lastWeek = WeekClock.AddWeeks(ctx.TargetWeek, -1);

        foreach (var st in ctx.Students)
        {
            if (st.Latest is null || Weakest(st.Latest.Scores) is not { } weakest) continue;
            var (skill, score) = weakest;
            var name = ShortName(st.FullName);
            var skillLabel = Skills.Labels[skill];
            var skillErrors = st.Errors.Where(e => e.Skill == skill).ToList();
            var support = skillErrors.Count == 0 ? SupportMode.TEXT : skillErrors.Max(e => e.Support);

            // 3.1 Kế hoạch học tập tuần
            var (count, level) = score < o.WeakBelow ? (o.PlanCountWeak, 1) : score < o.MediumBelow ? (o.PlanCountMedium, 2) : (o.PlanCountStrong, 3);
            var reason = $"đây là kỹ năng em có điểm thấp nhất ({score}/100)";
            if (st.SkillResults.TryGetValue(skill, out var r) && r.Total > 0)
            {
                reason += $"; {evidence} em làm đúng {r.Correct}/{r.Total} bài ở kỹ năng này";
                if (skillErrors.FirstOrDefault() is { } top)
                    reason += $" và mắc lỗi {top.ErrorCode} ({ErrorLabels.LowerFirst(ErrorLabels.Names[top.ErrorCode])}) {top.Count} lần";
            }
            Add(new NewProposal(
                ProposalKind.WEEKLY_PLAN,
                [st.StudentId],
                $"Kế hoạch học tập tuần {WeekClock.ShortDate(ctx.TargetWeek)} cho em {st.FullName}",
                $"Tuần này, em {name} tập trung kỹ năng {skillLabel}: {count} bài, độ khó bậc {level}, {ErrorLabels.SupportPhrase[support]}. Lý do: {reason}.",
                new ProposalData { Skill = skill, Count = count, Level = level, Support = support, Score = score }));

            // 3.2 Đưa về mức hỗ trợ nhiều
            if (score < o.WeakBelow)
            {
                var repeated = ctx.Existing.Any(e =>
                    e.Kind == ProposalKind.SUPPORT_LEVEL && e.Week == lastWeek && e.Decision == ProposalDecision.REJECTED
                    && e.StudentIds.Contains(st.StudentId) && e.Data?.Skill == skill);
                var body = $"Em {name} có điểm năng lực {score}/100 ở kỹ năng {skillLabel}. Đề xuất đưa em về bậc 1, {ErrorLabels.SupportPhrase[support]}, trong 1 tuần để em lấy lại tự tin.";
                if (repeated) body += " " + RepeatedNote;
                Add(new NewProposal(
                    ProposalKind.SUPPORT_LEVEL,
                    [st.StudentId],
                    $"Đưa em {st.FullName} về mức hỗ trợ nhiều – {skillLabel}",
                    body,
                    new ProposalData { Skill = skill, Level = 1, Support = support, Score = score, RepeatedFromLastWeek = repeated ? true : null }));
            }

            // 3.5 Gặp riêng học sinh: 🔴 hai tuần chốt liền nhau
            if (st.Color == StatusColor.RED && st.PreviousColor == StatusColor.RED)
            {
                var why = st.Status?.OverriddenByTeacher?.Reason ?? st.Status?.Reason;
                Add(new NewProposal(
                    ProposalKind.MEET_STUDENT,
                    [st.StudentId],
                    $"Gặp riêng em {st.FullName}",
                    $"Em {name} ở mức 🔴 Cần hỗ trợ 2 tuần liền{(string.IsNullOrEmpty(why) ? "" : $" ({why})")}. Đề nghị thầy/cô gặp riêng em để tìm hiểu nguyên nhân và động viên em.",
                    new ProposalData()));
            }
        }

        // 3.4 Bài ôn nhóm: cùng mã lỗi ở ≥ N học sinh và ≥ tỷ lệ sĩ số
        var byCode = ctx.Students
            .SelectMany(st => st.Errors.Select(e => (e.ErrorCode, st)))
            .GroupBy(x => x.ErrorCode)
            .Select(g => (Code: g.Key, Students: g.Select(x => x.st).DistinctBy(s => s.StudentId).ToList()))
            .OrderByDescending(g => g.Students.Count).ThenBy(g => g.Code);
        foreach (var (code, group) in byCode)
        {
            var n = group.Count;
            if (n < o.GroupMinStudents || ctx.ClassSize <= 0 || n < o.GroupMinRatio * ctx.ClassSize) continue;
            var topic = ErrorLabels.ReviewTopic.GetValueOrDefault(code, "Ôn lại kiến thức");
            var pct = (int)Rubric.JsRound(n * 100.0 / ctx.ClassSize);
            var names = string.Join(", ", group.Select(s => ShortName(s.FullName)));
            Add(new NewProposal(
                ProposalKind.GROUP_REVIEW,
                group.Select(s => s.StudentId).ToList(),
                $"Giao bài ôn \"{topic}\" cho {n} em",
                $"{n}/{ctx.ClassSize} em ({pct}%) lớp {ctx.ClassName} {evidence} {ErrorLabels.Describe.GetValueOrDefault(code, "mắc cùng một lỗi")} (lỗi {code}): {names}. Đề xuất giao bài ôn \"{topic}\" cho {n} em này, hạn trong {o.GroupDueDays} ngày.",
                new ProposalData { ErrorCode = code, DueInDays = o.GroupDueDays }));
        }
        return result;
    }
}
