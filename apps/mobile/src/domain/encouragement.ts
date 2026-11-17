import type { SkillCode, SkillScores } from './types';
import { SKILL_CODES, SKILL_LABELS } from './types';

/** Lời động viên cho học sinh. Không dùng từ chê bai ("yếu", "kém"). */
export function encouragement(scores: SkillScores): string {
  const known = SKILL_CODES.filter((s) => scores[s] !== null) as SkillCode[];
  if (known.length === 0) return 'Em hãy làm bài đánh giá đầu vào để xem hồ sơ năng lực của mình nhé!';
  const best = known.reduce((a, b) => ((scores[b] as number) > (scores[a] as number) ? b : a));
  const lowest = known.reduce((a, b) => ((scores[b] as number) < (scores[a] as number) ? b : a));
  const lowScore = scores[lowest] as number;
  if (lowScore >= 80) return 'Tuyệt vời! Em đang học rất tốt ở tất cả các phần. Cứ giữ vững phong độ nhé!';
  if (best === lowest) return `Em đã bắt đầu rất tốt với phần "${SKILL_LABELS[best]}". Cố lên nhé!`;
  return `Em làm tốt nhất phần "${SKILL_LABELS[best]}". Mình cùng luyện thêm phần "${SKILL_LABELS[lowest]}" nhé, em sẽ tiến bộ nhanh thôi!`;
}
