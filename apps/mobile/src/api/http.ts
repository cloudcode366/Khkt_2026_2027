import { Api, ApiError } from './types';

/**
 * TODO: backend — cài đặt gọi ASP.NET Core (REST) và nhận kết quả chấm qua SignalR.
 * Base URL lấy từ EXPO_PUBLIC_API_URL.
 */
const notImplemented = async (): Promise<never> => {
  throw new ApiError('NOT_IMPLEMENTED', 'Chưa có backend thật (EXPO_PUBLIC_API_MODE=http)');
};

export const httpApi: Api = {
  auth: { login: notImplemented, changePassword: notImplemented },
  assessment: { getPlacementAssessment: notImplemented },
  attempts: { submitAttempt: notImplemented, getGradingUpdates: notImplemented },
  profile: { getLatestSnapshot: notImplemented },
};
