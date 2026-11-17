// Interface của lớp api. UI chỉ gọi các interface này; bản mock nằm ở ./mock, bản http để sau.
import type {
  Attempt,
  ClassRoom,
  ErrorCode,
  Proposal,
  Question,
  RubricScore,
  SkillCode,
  StatusColor,
  StudentStatus,
  Trend,
  User,
  WeeklySnapshot,
} from '../domain/types';

export interface DashboardRow {
  student: User;
  status: StudentStatus;
}

export interface ClassDashboard {
  classRoom: ClassRoom;
  /** Tuần đang xét (ISO, thứ Hai). */
  weekStart: string;
  /** Số thứ tự tuần kể từ tuần đầu có dữ liệu (Tuần 1, 2, 3...). */
  weekNumber: number;
  /** Đã xếp 🔴 → 🟡 → 🟢 → ⚪. */
  rows: DashboardRow[];
}

export interface AttemptView {
  attempt: Attempt;
  question: Question;
}

export interface StudentDetail {
  student: User;
  status: StudentStatus;
  /** Điểm theo tuần, cũ → mới. */
  history: WeeklySnapshot[];
  skillTrends: Record<SkillCode, Trend>;
  assigned: number;
  completed: number;
  /** Mới nhất trước. */
  attempts: AttemptView[];
  /** Nhận xét AI đã được giáo viên duyệt (đồng ý hoặc chỉnh sửa). */
  approvedComments: Proposal[];
}

export interface ReviewItem extends AttemptView {
  student: User;
}

export interface AuthApi {
  login(username: string, password: string): Promise<User>;
  getUser(id: string): Promise<User | null>;
}

export interface ClassApi {
  listClasses(actor: User): Promise<ClassRoom[]>;
  getDashboard(classId: string): Promise<ClassDashboard>;
  getStudentDetail(studentId: string): Promise<StudentDetail>;
  /** Giáo viên đổi màu, bắt buộc có lý do. Giữ tới lần đánh giá lại tuần sau. */
  overrideStatus(actor: User, studentId: string, color: StatusColor, reason: string): Promise<void>;
  clearOverride(actor: User, studentId: string): Promise<void>;
}

export interface ReviewApi {
  /** Câu viết/nói AI đã chấm (hoặc máy nghe không rõ) mà giáo viên chưa xem. */
  listPending(classId: string): Promise<ReviewItem[]>;
  /** Giáo viên lưu điểm từng tiêu chí và loại lỗi → gradingStatus = TEACHER_EDITED. */
  saveReview(actor: User, attemptId: string, rubric: RubricScore, errorCodes: ErrorCode[]): Promise<Attempt>;
}

export type ProposalAction =
  | { decision: 'ACCEPTED' }
  | { decision: 'EDITED'; editedBody: string }
  | { decision: 'REJECTED'; rejectReason?: string };

export interface ProposalApi {
  /** Ban giám hiệu chỉ nhận đề xuất đã duyệt (ACCEPTED / EDITED). */
  list(actor: User, classId: string): Promise<Proposal[]>;
  decide(actor: User, proposalId: string, action: ProposalAction): Promise<Proposal>;
}

export interface Api {
  auth: AuthApi;
  classes: ClassApi;
  reviews: ReviewApi;
  proposals: ProposalApi;
}
