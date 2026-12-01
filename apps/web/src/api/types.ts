// Interface của lớp api. UI chỉ gọi các interface này; bản mock nằm ở ./mock, bản http để sau.
import type { ErrorCount } from '../domain/weekly';
import type {
  Attempt,
  ClassRoom,
  EditedPlan,
  ErrorCode,
  Proposal,
  Level,
  Question,
  QuestionType,
  RubricScore,
  SkillCode,
  SkillScores,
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
  /** Số đề xuất chưa xử lý quá 3 ngày. Chỉ có với giáo viên (ban giám hiệu không thấy đề xuất chưa duyệt). */
  overdueProposals?: number;
}

/** Kết quả nút "Đánh giá lại". */
export interface ReevaluateResult {
  dashboard: ClassDashboard;
  /** Số học sinh được tính lại điểm tuần (điểm của dữ liệu mẫu không bị ghi đè). */
  updatedStudents: number;
  /** Số đề xuất mới (đề xuất đã có trong tuần không tạo lại). */
  createdProposals: number;
}

export type { ErrorCount } from '../domain/weekly';

/** Hồ sơ năng lực trong tuần: tính trực tiếp từ bài làm tuần hiện tại, chưa phải điểm tuần (màu không đổi theo). */
export interface LiveWeekProfile {
  weekStart: string;
  scores: SkillScores;
  attemptCount: number;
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
  /** Bộ đếm lỗi tuần hiện tại (chỉ giáo viên / ban giám hiệu). */
  errorCounts?: ErrorCount[];
  /** Hồ sơ trong tuần, cập nhật ngay khi giáo viên sửa điểm. */
  currentWeek?: LiveWeekProfile;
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
  /** Nút "Đánh giá lại" (chỉ giáo viên): tính điểm tuần hiện tại cho cả lớp, sinh đề xuất của tuần nếu chưa có. Không xoá màu GV đổi. */
  reevaluate(actor: User, classId: string): Promise<ReevaluateResult>;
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
  | { decision: 'EDITED'; editedBody: string; editedPlan?: EditedPlan }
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

/** Học sinh trong trang "Học sinh của lớp". */
export interface StudentAccount {
  id: string;
  fullName: string;
  username: string;
  /** yyyy-MM-dd */
  dateOfBirth?: string;
  /** true = chưa đổi mật khẩu tạm. */
  mustChangePassword: boolean;
}

export interface NewStudent {
  fullName: string;
  /** yyyy-MM-dd */
  dateOfBirth?: string;
}

/** Tài khoản vừa tạo / vừa cấp lại mật khẩu. `tempPassword` chỉ có một lần trong phản hồi, server không lưu dạng rõ. */
export interface CreatedAccount {
  id: string;
  fullName: string;
  username: string;
  tempPassword: string;
}

export interface ResetPasswordResult {
  username: string;
  tempPassword: string;
}

export interface TeacherAccount {
  id: string;
  fullName: string;
  username: string;
  mustChangePassword: boolean;
  classIds: string[];
}

/** Tài khoản ban giám hiệu (luôn xem được mọi lớp). */
export interface PrincipalAccount {
  id: string;
  fullName: string;
  username: string;
  mustChangePassword: boolean;
}

/**
 * Quản lý tài khoản và lớp. Giáo viên (lớp mình) và ban giám hiệu: học sinh của lớp.
 * Chỉ ban giám hiệu: giáo viên, tài khoản BGH khác, tạo lớp, đổi tên / đổi giáo viên của lớp.
 */
export interface AccountApi {
  listStudents(classId: string): Promise<StudentAccount[]>;
  /** Tối đa 60 em mỗi lần. Server tự sinh tên đăng nhập và mật khẩu tạm. */
  addStudents(classId: string, students: NewStudent[]): Promise<CreatedAccount[]>;
  /** Gỡ khỏi lớp: tài khoản bị khoá, bài làm cũ giữ nguyên. */
  removeStudent(classId: string, studentId: string): Promise<void>;
  /** Mật khẩu tạm mới, bắt đổi lại, đăng xuất mọi phiên cũ của tài khoản đó. */
  resetPassword(userId: string): Promise<ResetPasswordResult>;
  listTeachers(): Promise<TeacherAccount[]>;
  /** `username` bỏ trống thì server tự sinh từ họ tên. Trùng → lỗi 409. */
  createTeacher(fullName: string, username?: string): Promise<CreatedAccount>;
  listPrincipals(): Promise<PrincipalAccount[]>;
  /** Như createTeacher; BGH mới xem được mọi lớp. Cấp lại mật khẩu qua resetPassword (không cho chính mình). */
  createPrincipal(fullName: string, username?: string): Promise<CreatedAccount>;
  createClass(name: string, teacherId: string): Promise<ClassRoom>;
  updateClass(classId: string, changes: { name?: string; teacherId?: string }): Promise<ClassRoom>;
}

/** Một câu trong trang Ngân hàng câu hỏi. */
export interface QuestionBankItem {
  question: Question;
  /**
   * Ẩn với người xem: giáo viên = BGH ẩn toàn trường hoặc chính giáo viên đã ẩn (chỉ áp cho lớp mình);
   * BGH = ẩn toàn trường. Câu ẩn không giao trong luyện tập nữa (bài làm cũ giữ nguyên).
   */
  hidden: boolean;
  /** BGH đã ẩn câu toàn trường — giáo viên không bỏ ẩn được. */
  hiddenBySchool: boolean;
  /** Giáo viên sở hữu câu riêng (chỉ giao cho lớp của giáo viên đó); không có = câu chung. */
  ownerId?: string;
  /** Tên giáo viên sở hữu. */
  ownerName?: string;
  /** Số bài làm học sinh đã nộp cho câu này. */
  attemptCount: number;
  /** Mã người nhập; không có = nội dung có sẵn. */
  createdBy?: string;
  /** ISO. */
  createdAt?: string;
}

export interface QuestionFilter {
  topic?: string;
  skill?: SkillCode;
  level?: Level;
  type?: QuestionType;
  includeHidden?: boolean;
  /** Nguồn: `shared` = câu chung (có sẵn / BGH nhập), `mine` = câu do chính mình nhập. Mặc định tất cả. */
  scope?: QuestionScope;
  /** Chỉ BGH: câu riêng của giáo viên này. */
  ownerId?: string;
}

export type QuestionScope = 'all' | 'shared' | 'mine';

/** Lỗi nhập theo câu. `row` = thứ tự câu trong mảng gửi lên (từ 1), không phải số dòng Excel. */
export interface ImportError {
  row: number;
  message: string;
}

export interface ImportResult {
  /** Số câu đã thêm (dryRun: số câu sẽ thêm). Có lỗi thì không thêm câu nào. */
  created: number;
  errors: ImportError[];
  /** Các câu hợp lệ đã chuẩn hoá (kèm mã tự sinh). */
  questions: Question[];
}

/** Ngân hàng câu hỏi (giáo viên, ban giám hiệu). */
export interface QuestionBankApi {
  list(filter?: QuestionFilter): Promise<QuestionBankItem[]>;
  topics(): Promise<string[]>;
  /** `dryRun` = chỉ kiểm tra (xem trước). Mã câu để trống thì server tự sinh. Tối đa 500 câu. */
  import(questions: Question[], dryRun: boolean): Promise<ImportResult>;
  setHidden(questionId: string, hidden: boolean): Promise<QuestionBankItem>;
}

export interface Api {
  auth: AuthApi;
  accounts: AccountApi;
  questions: QuestionBankApi;
  classes: ClassApi;
  reviews: ReviewApi;
  proposals: ProposalApi;
  realtime: RealtimeApi;
}
