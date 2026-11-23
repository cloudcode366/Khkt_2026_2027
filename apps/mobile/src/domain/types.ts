/**
 * Hợp đồng dữ liệu chung — CHÉP ĐÚNG từ `.trellis/tasks/11-17-demo-mvp/design.md` mục 2.
 * Không đổi tên kiểu / giá trị mã ở đây mà không sửa đồng thời design.md và apps/web.
 */

export type Role = 'STUDENT' | 'TEACHER' | 'PRINCIPAL';

/** 6 kỹ năng đã chốt */
export type SkillCode = 'NB' | 'YC' | 'NN' | 'SX' | 'DD' | 'LN';
export const SKILL_LABELS: Record<SkillCode, string> = {
  NB: 'Nhận biết thông tin',
  YC: 'Xác định ý chính',
  NN: 'Hiểu nguyên nhân',
  SX: 'Sắp xếp sự kiện',
  DD: 'Diễn đạt',
  LN: 'Trả lời bằng lời nói',
};
export const SKILL_CODES: SkillCode[] = ['NB', 'YC', 'NN', 'SX', 'DD', 'LN'];

/** 14 loại lỗi + Khác (docs/de-xuat-loai-loi.md). Chỉ giáo viên thấy. */
export type ErrorCode =
  | 'A1' | 'A2' | 'A3' | 'A4'
  | 'B1' | 'B2' | 'B3' | 'B4'
  | 'C1' | 'C2' | 'C3' | 'C4'
  | 'D1' | 'D2' | 'OTHER';

export type StatusColor = 'NO_DATA' | 'RED' | 'YELLOW' | 'GREEN';
// Nhãn: ⚪ Chưa đủ dữ liệu · 🔴 Cần hỗ trợ · 🟡 Cần theo dõi · 🟢 Học tốt

export type Trend = 'UP' | 'FLAT' | 'DOWN' | null; // null = tuần đầu

export type QuestionType = 'MCQ' | 'ORDER' | 'WRITE' | 'SPEAK';
export type Level = 1 | 2 | 3;

export interface Option { id: string; text: string; errorCode?: ErrorCode } // errorCode chỉ có ở đáp án sai

export interface Question {
  id: string;
  type: QuestionType;
  skill: SkillCode;            // kỹ năng chính
  level: Level;
  topic?: string;              // chủ đề (tuỳ chọn), ví dụ "Nhà Trần" — lọc ngân hàng câu hỏi
  prompt: string;
  passage?: string;            // đoạn đọc kèm (nếu có)
  options?: Option[];          // MCQ
  correctOptionId?: string;    // MCQ
  items?: Option[];            // ORDER: các sự kiện (thứ tự hiển thị xáo trộn)
  correctOrder?: string[];     // ORDER: id theo thứ tự đúng
  orderErrorCode?: ErrorCode;  // ORDER: thường B4
  keyPoints?: string[];        // WRITE/SPEAK: 1–3 ý chính
  sampleAnswer?: string;       // WRITE/SPEAK
  graderNote?: string;
  hint?: string;               // lời gợi ý thân thiện cho học sinh khi sai
}

export type GradingStatus = 'LOCAL' | 'PENDING' | 'GRADED' | 'NEEDS_REVIEW' | 'TEACHER_EDITED';

export interface RubricScore { content: number; focus: number; expression: number; total: number } // 7/2/1, total làm tròn 0.5

export interface Attempt {
  id: string;
  studentId: string;
  questionId: string;
  answer: { optionId?: string; order?: string[]; text?: string; audioUri?: string };
  startedAt: string;            // ISO
  submittedAt: string;          // ISO
  durationMs: number;
  correct?: boolean;            // MCQ/ORDER
  rubric?: RubricScore;         // WRITE/SPEAK
  result?: 'PASS' | 'PARTIAL' | 'FAIL'; // >=8 / 5–7.5 / <5 ; MCQ đúng=PASS, sai=FAIL
  errorCodes: ErrorCode[];
  gradingStatus: GradingStatus;
  synced: boolean;              // mobile: đã gửi lên server chưa
}

export type SkillScores = Record<SkillCode, number | null>; // 0–100, null = chưa có dữ liệu

export interface WeeklySnapshot { studentId: string; weekStart: string; scores: SkillScores; average: number | null }

export interface StudentStatus {
  studentId: string;
  color: StatusColor;
  reason: string;               // 1 dòng lý do
  trend: Trend;
  average: number | null;
  overriddenByTeacher?: { color: StatusColor; reason: string };
}

export interface User { id: string; role: Role; fullName: string; username: string; mustChangePassword: boolean; classIds: string[]; dateOfBirth?: string }
export interface ClassRoom { id: string; name: string; teacherId: string; studentIds: string[] }

export type ProposalKind = 'WEEKLY_PLAN' | 'SUPPORT_LEVEL' | 'AI_COMMENT' | 'GROUP_REVIEW' | 'MEET_STUDENT';
export type ProposalDecision = 'PENDING' | 'ACCEPTED' | 'EDITED' | 'REJECTED';
export interface Proposal {
  id: string; kind: ProposalKind; studentIds: string[]; title: string; body: string; createdAt: string; decision: ProposalDecision; rejectReason?: string; editedBody?: string;
  weekStart?: string;           // tuần áp dụng (đề xuất do hệ thống sinh)
  data?: ProposalData;          // nội dung có cấu trúc (đề xuất do hệ thống sinh)
}

/** Cách hỗ trợ: chữ → hình ảnh → từ khoá → câu mẫu → nói. */
export type SupportMode = 'TEXT' | 'IMAGE' | 'KEYWORD' | 'SAMPLE' | 'SPEECH';
export interface EditedPlan { count: number; level?: Level; support?: SupportMode }
export interface ProposalData {
  skill?: SkillCode; count?: number; level?: Level; support?: SupportMode; score?: number;
  errorCode?: ErrorCode; dueInDays?: number; repeatedFromLastWeek?: boolean;
  edited?: EditedPlan;          // WEEKLY_PLAN: phần giáo viên chỉnh
}
