namespace Khkt.Api.Domain;

/// <summary>Cách tính điểm năng lực (ALS). Công thức chính thức chưa chốt (K4) → đặt sau interface để thay sau.</summary>
public interface ISkillScorer
{
    Dictionary<SkillCode, int?> Score(IEnumerable<AttemptDto> attempts, IReadOnlyDictionary<string, QuestionDto> questions);
}

/// <summary>
/// ALS tạm, chép apps/web/src/domain/skillScorer.ts (đúng design.md mục 3):
/// tỷ lệ đúng có trọng số × 100 (PASS=1, PARTIAL=0,5, FAIL=0).
/// WRITE/SPEAK: 9/10 vào kỹ năng chính, 1/10 vào DD (WRITE) hoặc LN (SPEAK).
/// Bỏ qua attempt chưa có kết quả.
/// </summary>
public sealed class WeightedRatioScorer : ISkillScorer
{
    private static double Value(AttemptResult r) => r switch { AttemptResult.PASS => 1, AttemptResult.PARTIAL => 0.5, _ => 0 };

    public Dictionary<SkillCode, int?> Score(IEnumerable<AttemptDto> attempts, IReadOnlyDictionary<string, QuestionDto> questions)
    {
        var earned = Skills.All.ToDictionary(s => s, _ => 0.0);
        var weight = Skills.All.ToDictionary(s => s, _ => 0.0);
        void Add(SkillCode s, double w, double v) { earned[s] += w * v; weight[s] += w; }

        foreach (var a in attempts)
        {
            if (a.Result is null || !questions.TryGetValue(a.QuestionId, out var q)) continue;
            var v = Value(a.Result.Value);
            if (q.Type is QuestionType.WRITE or QuestionType.SPEAK)
            {
                Add(q.Skill, 0.9, v);
                Add(q.Type == QuestionType.WRITE ? SkillCode.DD : SkillCode.LN, 0.1, v);
            }
            else
            {
                Add(q.Skill, 1, v);
            }
        }

        return Skills.All.ToDictionary(s => s, s => weight[s] == 0 ? (int?)null : (int)Rubric.JsRound(earned[s] / weight[s] * 100));
    }
}
