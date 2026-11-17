import type { Attempt, Question, User, WeeklySnapshot } from '../domain/types';

export type ApiErrorKind = 'NETWORK' | 'AUTH' | 'VALIDATION' | 'NOT_IMPLEMENTED';

export class ApiError extends Error {
  constructor(
    public readonly kind: ApiErrorKind,
    message: string,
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

/** Kết quả chấm do server gửi về (sau này qua SignalR). */
export type GradingUpdate = Pick<Attempt, 'id' | 'rubric' | 'result' | 'errorCodes' | 'gradingStatus'>;

export interface AuthApi {
  login(username: string, password: string): Promise<User>;
  changePassword(userId: string, oldPassword: string, newPassword: string): Promise<User>;
}

export interface AssessmentApi {
  getPlacementAssessment(): Promise<Assessment>;
}

export interface AttemptApi {
  /** Gửi một bài làm lên server. Gửi lại cùng id phải an toàn (idempotent). */
  submitAttempt(attempt: Attempt): Promise<void>;
  /** Lấy kết quả chấm của các bài WRITE/SPEAK đang chờ. Bài chưa chấm xong thì không trả về. */
  getGradingUpdates(attemptIds: string[]): Promise<GradingUpdate[]>;
}

export interface ProfileApi {
  getLatestSnapshot(studentId: string): Promise<WeeklySnapshot | null>;
}

export interface Api {
  auth: AuthApi;
  assessment: AssessmentApi;
  attempts: AttemptApi;
  profile: ProfileApi;
}
