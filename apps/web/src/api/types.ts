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
  /** Khôi phục phiên cũ. Bản http trả null khi không còn token hợp lệ. */
  getUser(id: string): Promise<User | null>;
  /**
   * Đổi mật khẩu (bắt buộc ở lần đăng nhập đầu khi `mustChangePassword`). Server thu hồi mọi token cũ và trả token
   * mới; bản http lưu token mới ngay nên không bị đăng xuất. Trả user đã bỏ cờ mustChangePassword.
   */
  changePassword(oldPassword: string, newPassword: string): Promise<User>;
  /** Xoá phiên phía client (token). */
  logout(): void;
  /** Gọi khi server báo hết phiên (401). Trả hàm huỷ đăng ký. */
  onSessionExpired(listener: () => void): () => void;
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
  /** File ghi âm câu nói (đã kèm token). null khi không có / đã quá 30 ngày / bản mock. */
  getAudio(attemptId: string): Promise<Blob | null>;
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

/** Sự kiện SignalR `attemptGraded`: một bài viết/nói của lớp vừa được chấm hoặc giáo viên vừa sửa điểm. */
export interface AttemptGradedEvent {
  attemptId: string;
  studentId: string;
  questionId: string;
  gradingStatus: Attempt['gradingStatus'];
}

export interface RealtimeApi {
  /**
   * Nghe bài được chấm của các lớp mình. `event = null` nghĩa là vừa kết nối lại
   * (có thể đã sót sự kiện) → nên tải lại toàn bộ. Trả hàm huỷ đăng ký.
   */
  onAttemptGraded(listener: (event: AttemptGradedEvent | null) => void): () => void;
}

export interface Api {
  auth: AuthApi;
  classes: ClassApi;
  reviews: ReviewApi;
  proposals: ProposalApi;
  realtime: RealtimeApi;
}
