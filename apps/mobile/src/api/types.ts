import type { Attempt, Level, Question, SkillCode, SupportMode, User, WeeklySnapshot } from '../domain/types';

/**
 * NETWORK: không gọi được server (mất mạng, server tắt).
 * AUTH: sai mật khẩu / hết phiên (401) / không có quyền (403).
 * VALIDATION: dữ liệu bị từ chối (400, 404, 409).
 * SERVER: lỗi phía server (5xx).
 */
export type ApiErrorKind = 'NETWORK' | 'AUTH' | 'VALIDATION' | 'SERVER' | 'NOT_IMPLEMENTED';

export class ApiError extends Error {
  constructor(
    public readonly kind: ApiErrorKind,
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface Assessment {
  id: string;
  title: string;
  questions: Question[];
}

/**
 * Kết quả chấm do server gửi về (qua SignalR `gradingUpdated` hoặc GET grading-updates).
 * Không có `errorCodes`: mã lỗi chỉ giáo viên thấy, server không gửi cho học sinh.
 */
export type GradingUpdate = Pick<Attempt, 'id' | 'rubric' | 'result' | 'gradingStatus'>;

/** Kết quả nhận từng bài khi gửi theo lô. DUPLICATE = server đã có bài này (coi như gửi thành công). */
export interface SubmitResult {
  id: string;
  status: 'ACCEPTED' | 'DUPLICATE' | 'REJECTED';
  gradingStatus?: Attempt['gradingStatus'];
  error?: string;
}

export interface AuthApi {
  login(username: string, password: string): Promise<User>;
  changePassword(userId: string, oldPassword: string, newPassword: string): Promise<User>;
  /** Xoá phiên (token) trên máy. */
  logout(): Promise<void>;
  /** Báo khi server trả 401 (token hết hạn / không hợp lệ) → app tự đăng xuất. Trả hàm huỷ đăng ký. */
  onUnauthorized(listener: () => void): () => void;
}

export interface AssessmentApi {
  getPlacementAssessment(): Promise<Assessment>;
}

export interface AttemptApi {
  /** Gửi một bài làm lên server. Gửi lại cùng id phải an toàn (idempotent). */
  submitAttempt(attempt: Attempt): Promise<void>;
  /** Gửi nhiều bài một lần (idempotent theo id). Trả kết quả theo từng bài. */
  submitBatch(attempts: Attempt[]): Promise<SubmitResult[]>;
  /** Gửi file ghi âm của câu SPEAK (sau khi bài đã được gửi). Gửi lại an toàn. */
  uploadAudio(attemptId: string, fileUri: string): Promise<void>;
  /** Lấy kết quả chấm của các bài WRITE/SPEAK đang chờ. Bài chưa chấm xong thì không trả về. */
  getGradingUpdates(attemptIds: string[]): Promise<GradingUpdate[]>;
}

/** Kế hoạch tuần đã duyệt mà bài luyện làm theo. */
export interface PracticePlan {
  skill?: SkillCode;
  level: Level;
  support?: SupportMode;
}

/** GET /api/practice/session — phiên luyện tập tuần này (lưu trên máy để làm offline). */
export interface PracticeSession {
  /** Thứ Hai của tuần (yyyy-MM-dd, giờ Việt Nam). */
  weekStart: string;
  /** Số bài được giao tuần này (K17). */
  assigned: number;
  /** Số câu khác nhau đã nộp lên server trong tuần (lúc tải phiên). */
  completed: number;
  /** Kế hoạch đã duyệt; null = chưa có kế hoạch. */
  plan: PracticePlan | null;
  /** Kỹ năng trọng tâm thực dùng (theo kế hoạch, hoặc kỹ năng yếu nhất). Không có = trộn các kỹ năng. */
  focusSkill?: SkillCode;
  /** Bậc bắt đầu (theo kế hoạch, mặc định 1). */
  startLevel: Level;
  /** Kho câu (~30), theo thứ tự ưu tiên của server: câu chưa làm trước. */
  questions: Question[];
}

export interface PracticeApi {
  getSession(): Promise<PracticeSession>;
}

export interface ProfileApi {
  getLatestSnapshot(studentId: string): Promise<WeeklySnapshot | null>;
}

export interface RealtimeHandlers {
  /** Server chấm xong / giáo viên sửa điểm một bài của học sinh. */
  onGradingUpdated(update: GradingUpdate): void;
  /** Đã kết nối (lần đầu hoặc sau khi mất kết nối) → nên hỏi lại các bài còn PENDING để không sót kết quả. */
  onConnected?(): void;
}

export interface RealtimeConnection {
  isConnected(): boolean;
  stop(): Promise<void>;
}

export interface RealtimeApi {
  /** Mở kết nối nhận kết quả chấm. Bản mock không có kết nối (isConnected luôn false → app tự hỏi định kỳ). */
  connect(handlers: RealtimeHandlers): RealtimeConnection;
}

export interface Api {
  auth: AuthApi;
  assessment: AssessmentApi;
  attempts: AttemptApi;
  practice: PracticeApi;
  profile: ProfileApi;
  realtime: RealtimeApi;
}
