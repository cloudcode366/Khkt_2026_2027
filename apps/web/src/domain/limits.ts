// Giới hạn nhập liệu — khớp với server (backend: AuthService, ClassService, ProposalService).

/** Mật khẩu mới tối thiểu (AuthService.MinPasswordLength). */
export const MIN_PASSWORD_LENGTH = 6;
/** Lý do đổi màu học sinh (ClassService.MaxReasonLength). */
export const MAX_OVERRIDE_REASON_LENGTH = 500;
/** Bản chỉnh sửa đề xuất, lý do không áp dụng (ProposalService.MaxTextLength). */
export const MAX_PROPOSAL_TEXT_LENGTH = 2000;
/** Số bài của kế hoạch tuần giáo viên chỉnh (ProposalService.MaxPlanCount). */
export const MAX_PLAN_COUNT = 50;
/** Số học sinh tối đa mỗi lần thêm (AccountService.MaxStudentsPerBatch). */
export const MAX_STUDENTS_PER_BATCH = 60;
/** Độ dài họ và tên (AccountService.MinFullNameLength / MaxFullNameLength). */
export const MIN_FULL_NAME_LENGTH = 2;
export const MAX_FULL_NAME_LENGTH = 80;
/** Tên lớp (AccountService.MaxClassNameLength). */
export const MAX_CLASS_NAME_LENGTH = 50;
/** Tên đăng nhập giáo viên tự đặt (AccountService.MinUsernameLength / MaxUsernameLength). */
export const MIN_USERNAME_LENGTH = 3;
export const MAX_USERNAME_LENGTH = 32;
