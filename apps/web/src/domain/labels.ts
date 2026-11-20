import type { ErrorCode, ProposalKind, SkillCode, StatusColor, SupportMode } from './types';

export const SKILL_CODES: SkillCode[] = ['NB', 'YC', 'NN', 'SX', 'DD', 'LN'];

/** Tên loại lỗi (docs/de-xuat-loai-loi.md). Chỉ hiển thị cho giáo viên / ban giám hiệu. */
export const ERROR_LABELS: Record<ErrorCode, string> = {
  A1: 'Nhầm nhân vật',
  A2: 'Nhầm mốc thời gian',
  A3: 'Nhầm sự kiện hoặc địa danh',
  A4: 'Hiểu sai nội dung',
  B1: 'Chọn chi tiết phụ thay cho ý chính',
  B2: 'Nhầm nguyên nhân với diễn biến hoặc kết quả',
  B3: 'Nêu nguyên nhân chưa đủ',
  B4: 'Sai trình tự',
  C1: 'Chép nguyên văn',
  C2: 'Câu chưa hoàn chỉnh',
  C3: 'Trả lời chưa đúng trọng tâm',
  C4: 'Câu nói quá ngắn hoặc ngắt quãng',
  D1: 'Bỏ trống',
  D2: 'Trả lời quá vội',
  OTHER: 'Khác',
};

export const ERROR_CODES = Object.keys(ERROR_LABELS) as ErrorCode[];

export const STATUS_LABELS: Record<StatusColor, string> = {
  NO_DATA: 'Chưa đủ dữ liệu',
  RED: 'Cần hỗ trợ',
  YELLOW: 'Cần theo dõi',
  GREEN: 'Học tốt',
};

export const STATUS_ICONS: Record<StatusColor, string> = {
  NO_DATA: '⚪',
  RED: '🔴',
  YELLOW: '🟡',
  GREEN: '🟢',
};

export const PROPOSAL_KIND_LABELS: Record<ProposalKind, string> = {
  WEEKLY_PLAN: 'Kế hoạch học tập tuần tới',
  SUPPORT_LEVEL: 'Đưa về mức hỗ trợ nhiều',
  AI_COMMENT: 'Nhận xét của AI',
  GROUP_REVIEW: 'Giao bài ôn cho nhóm',
  MEET_STUDENT: 'Gặp riêng học sinh',
};

/** Cách hỗ trợ theo thang đã chốt (docs/de-xuat-loai-loi.md). */
export const SUPPORT_LABELS: Record<SupportMode, string> = {
  TEXT: 'Lời gợi ý',
  IMAGE: 'Hình ảnh',
  KEYWORD: 'Từ khoá',
  SAMPLE: 'Câu mẫu',
  SPEECH: 'Lời nói',
};

export const SUPPORT_MODES = Object.keys(SUPPORT_LABELS) as SupportMode[];
