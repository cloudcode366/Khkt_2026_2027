// Bản cài đặt http gọi backend ASP.NET Core (hợp đồng: backend/README.md).
import type { Attempt, ClassRoom, Proposal, User } from '../../domain/types';
import type {
  Api,
  ClassDashboard,
  CreatedAccount,
  ImportResult,
  QuestionBankItem,
  ReevaluateResult,
  ResetPasswordResult,
  ReviewItem,
  StudentAccount,
  StudentDetail,
  PrincipalAccount,
  TeacherAccount,
} from '../types';
import { ApiError, createHttpClient, type HttpClientOptions } from './client';
import { createRealtime } from './realtime';

export { ApiError } from './client';

interface AuthResponse {
  token: string;
  expiresAt: string;
  user: User;
}

const enc = encodeURIComponent;

export function createHttpApi(options: HttpClientOptions): Api {
  const http = createHttpClient(options);
  const realtime = createRealtime(http);

  return {
    auth: {
      async login(username, password) {
        const res = await http.json<AuthResponse>(
          'POST',
          '/api/auth/login',
          { username: username.trim(), password, app: 'WEB' },
          { auth: false },
        );
        await realtime.stop();
        http.store.set({ token: res.token, expiresAt: res.expiresAt });
        return res.user;
      },
      async getUser(id) {
        if (!http.token()) return null;
        try {
          return await http.json<User>('GET', `/api/users/${enc(id)}`);
        } catch (e) {
          if (e instanceof ApiError && (e.status === 401 || e.status === 404)) return null;
          throw e;
        }
      },
      async changePassword(oldPassword, newPassword) {
        const res = await http.json<AuthResponse>('POST', '/api/auth/change-password', { oldPassword, newPassword });
        http.store.set({ token: res.token, expiresAt: res.expiresAt });
        await realtime.restart();
        return res.user;
      },
      logout() {
        http.store.set(null);
        void realtime.stop();
      },
      onSessionExpired: http.onSessionExpired,
    },

    accounts: {
      listStudents: (classId) => http.json<StudentAccount[]>('GET', `/api/classes/${enc(classId)}/students`),
      async addStudents(classId, students) {
        const res = await http.json<{ created: CreatedAccount[] }>('POST', `/api/classes/${enc(classId)}/students`, {
          students,
        });
        return res.created;
      },
      removeStudent: (classId, studentId) =>
        http.noContent('DELETE', `/api/classes/${enc(classId)}/students/${enc(studentId)}`),
      resetPassword: (userId) => http.json<ResetPasswordResult>('POST', `/api/users/${enc(userId)}/reset-password`),
      listTeachers: () => http.json<TeacherAccount[]>('GET', '/api/admin/teachers'),
      createTeacher: (fullName, username) =>
        http.json<CreatedAccount>('POST', '/api/admin/teachers', { fullName, username: username || undefined }),
      listPrincipals: () => http.json<PrincipalAccount[]>('GET', '/api/admin/principals'),
      createPrincipal: (fullName, username) =>
        http.json<CreatedAccount>('POST', '/api/admin/principals', { fullName, username: username || undefined }),
      createClass: (name, teacherId) => http.json<ClassRoom>('POST', '/api/classes', { name, teacherId }),
      updateClass: (classId, changes) => http.json<ClassRoom>('PUT', `/api/classes/${enc(classId)}`, changes),
    },

    questions: {
      list(filter = {}) {
        const params = new URLSearchParams();
        if (filter.topic) params.set('topic', filter.topic);
        if (filter.skill) params.set('skill', filter.skill);
        if (filter.level) params.set('level', String(filter.level));
        if (filter.type) params.set('type', filter.type);
        if (filter.includeHidden) params.set('includeHidden', 'true');
        if (filter.scope && filter.scope !== 'all') params.set('scope', filter.scope);
        if (filter.ownerId) params.set('ownerId', filter.ownerId);
        const qs = params.toString();
        return http.json<QuestionBankItem[]>('GET', `/api/questions${qs ? `?${qs}` : ''}`);
      },
      topics: () => http.json<string[]>('GET', '/api/questions/topics'),
      import: (questions, dryRun) => http.json<ImportResult>('POST', '/api/questions/import', { questions, dryRun }),
      setHidden: (questionId, hidden) =>
        http.json<QuestionBankItem>('PUT', `/api/questions/${enc(questionId)}/hidden`, { hidden }),
    },

    classes: {
      listClasses: () => http.json<ClassRoom[]>('GET', '/api/classes'),
      getDashboard: (classId) => http.json<ClassDashboard>('GET', `/api/classes/${enc(classId)}/dashboard`),
      getStudentDetail: (studentId) => http.json<StudentDetail>('GET', `/api/students/${enc(studentId)}/detail`),
      overrideStatus: (_actor, studentId, color, reason) =>
        http.noContent('PUT', `/api/students/${enc(studentId)}/status-override`, { color, reason }),
      clearOverride: (_actor, studentId) => http.noContent('DELETE', `/api/students/${enc(studentId)}/status-override`),
      reevaluate: (_actor, classId) => http.json<ReevaluateResult>('POST', `/api/classes/${enc(classId)}/reevaluate`),
    },

    reviews: {
      listPending: (classId) => http.json<ReviewItem[]>('GET', `/api/classes/${enc(classId)}/reviews`),
      // Server tự tính lại tổng; chỉ gửi 3 tiêu chí.
      saveReview: (_actor, attemptId, rubric, errorCodes) =>
        http.json<Attempt>('PUT', `/api/attempts/${enc(attemptId)}/review`, {
          rubric: { content: rubric.content, focus: rubric.focus, expression: rubric.expression },
          errorCodes,
        }),
      async getAudio(attemptId) {
        try {
          return await http.blob(`/api/attempts/${enc(attemptId)}/audio`);
        } catch (e) {
          if (e instanceof ApiError && e.status === 404) return null;
          throw e;
        }
      },
    },

    proposals: {
      list: (_actor, classId) => http.json<Proposal[]>('GET', `/api/classes/${enc(classId)}/proposals`),
      decide: (_actor, proposalId, action) =>
        http.json<Proposal>('POST', `/api/proposals/${enc(proposalId)}/decision`, action),
    },

    realtime: {
      onAttemptGraded: realtime.onAttemptGraded,
    },
  };
}
