# Thiết kế chung: hợp đồng dữ liệu cho demo

## 1. Cấu trúc repo

```
apps/
  mobile/   Expo (React Native, TypeScript, expo-router) — học sinh
  web/      Vite + React + TypeScript — giáo viên, ban giám hiệu
backend/    (sau) ASP.NET Core + SignalR
```

Chưa dùng workspace chung để tránh rủi ro Metro/monorepo khi gấp. Mỗi app có `src/domain/` **chép đúng** các kiểu dưới đây (cùng tên, cùng giá trị). Sau demo sẽ gom về `packages/shared`.

## 2. Kiểu dữ liệu (TypeScript, nguồn chuẩn)

```ts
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
export interface Proposal { id: string; kind: ProposalKind; studentIds: string[]; title: string; body: string; createdAt: string; decision: ProposalDecision; rejectReason?: string; editedBody?: string }
```

## 3. Quy tắc nghiệp vụ cần code (logic thuần, có unit test)

- **Chấm MCQ/ORDER trên máy** (mobile). Sai MCQ → `errorCodes = [option.errorCode]`. Sai ORDER → `orderErrorCode ?? 'B4'`.
- **D1**: bỏ trống. **D2** (K14): sai **và** `durationMs < max(1000, wordCount(prompt + passage + options) / 300 * 60000)`.
- **Chọn độ khó** (mục 1.4, chỉ dùng MCQ/ORDER): đúng 3 câu liền → +1 bậc (tối đa 3); sai 1 câu → −1 bậc (tối thiểu 1). Hằng số đặt ở một chỗ để chỉnh.
- **Rubric** (web, khi giáo viên sửa điểm): content ≤ 7, focus ∈ {0,1,2}, expression ∈ {0,0.5,1}; total làm tròn đến 0,5 gần nhất; PASS ≥ 8, PARTIAL 5–7,5, FAIL < 5.
- **ALS tạm** (chờ K4): điểm kỹ năng = tỷ lệ đúng có trọng số của các attempt của kỹ năng đó × 100 (PASS=1, PARTIAL=0,5, FAIL=0). WRITE/SPEAK: 9/10 điểm tính vào `skill`, 1/10 vào `DD` (WRITE) hoặc `LN` (SPEAK). Đặt sau interface `SkillScorer` để thay sau.
- **Xếp màu** (`docs/de-xuat-xep-mau-hoc-sinh.md`, xét từ trên xuống): NO_DATA → RED → YELLOW → GREEN; kỹ năng yếu < 50; xu hướng ±5; giảm mạnh ≥ 10; YELLOW khi làm < 1/2 số bài được giao. Luôn trả về `reason`.

## 4. Dữ liệu mock dùng chung

- Lớp **7A**, giáo viên `gv.lan` (Nguyễn Thị Lan), ban giám hiệu `bgh.hung`.
- Học sinh dùng 5 em trong ví dụ của tài liệu (An, Bình, Cường, Dũng, Hoa) cộng thêm khoảng 10 em, tổng ~15. Điểm tuần của An–Hoa **đúng như bảng ví dụ** trong `de-xuat-xep-mau-hoc-sinh.md`.
- Username học sinh: tên không dấu + ngày sinh `ddmmyy`, ví dụ `an.150313`. Mật khẩu mặc định `123456`, `mustChangePassword: true`.
- Bộ câu hỏi đánh giá đầu vào: ~18 câu MCQ/ORDER (3 câu × 6 kỹ năng; DD và LN mỗi kỹ năng thêm 1 câu WRITE/SPEAK), chủ đề Nhà Trần – kháng chiến chống Mông–Nguyên. Lấy ví dụ trong `docs/de-xuat-loai-loi.md` và `docs/de-xuat-tieu-chi-cham.md`. Kiến thức phải đúng sách giáo khoa; câu nào không chắc thì ghi `// TODO: nghiệp vụ kiểm tra`.

## 5. Lớp api

Mỗi app có `src/api/` với interface (ví dụ `AuthApi`, `AssessmentApi`, `ClassApi`) và một bản cài đặt `mock`. UI chỉ gọi interface. Biến môi trường chọn `mock` hay `http` (bản http để trống/TODO).
