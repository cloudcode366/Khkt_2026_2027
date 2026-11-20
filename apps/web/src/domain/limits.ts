// Giới hạn nhập liệu — khớp với server (backend: AuthService, ClassService, ProposalService).

/** Mật khẩu mới tối thiểu (AuthService.MinPasswordLength). */
export const MIN_PASSWORD_LENGTH = 6;
/** Lý do đổi màu học sinh (ClassService.MaxReasonLength). */
export const MAX_OVERRIDE_REASON_LENGTH = 500;
/** Bản chỉnh sửa đề xuất, lý do không áp dụng (ProposalService.MaxTextLength). */
export const MAX_PROPOSAL_TEXT_LENGTH = 2000;
/** Số bài của kế hoạch tuần giáo viên chỉnh (ProposalService.MaxPlanCount). */
export const MAX_PLAN_COUNT = 50;
