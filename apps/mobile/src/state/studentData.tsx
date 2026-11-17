import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, Assessment } from '../api';
import { DifficultyState, initialDifficulty, nextDifficulty } from '../domain/difficulty';
import { AttemptAnswer, buildAttempt } from '../domain/grading';
import type { Attempt, Question, WeeklySnapshot } from '../domain/types';
import { isOnline, subscribeNetwork } from '../net/network';
import { loadJson, saveJson, saveManyJson, StorageKeys } from '../storage/storage';
import { useSession } from './session';

export interface Progress {
  assessmentId: string;
  answeredIds: string[];
  difficulty: DifficultyState;
  finishedAt?: string;
}

interface StudentDataValue {
  loaded: boolean;
  assessment: Assessment | null;
  downloading: boolean;
  downloadError: string | null;
  downloadAssessment(): Promise<void>;
  progress: Progress | null;
  attempts: Attempt[];
  /** Chấm (nếu được) + lưu bài làm vào máy + đưa vào hàng đợi đồng bộ */
  recordAnswer(question: Question, answer: AttemptAnswer, startedAt: string): Promise<Attempt>;
  unsyncedCount: number;
  pendingGradingCount: number;
  syncing: boolean;
  syncNow(): void;
  snapshot: WeeklySnapshot | null;
}

const StudentDataContext = createContext<StudentDataValue | null>(null);
const SYNC_INTERVAL_MS = 3000;

function newId(): string {
  return `att-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function StudentDataProvider({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const studentId = user?.id ?? null;

  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const loaded = studentId !== null && loadedFor === studentId;
  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [attempts, setAttemptsState] = useState<Attempt[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [snapshot, setSnapshot] = useState<WeeklySnapshot | null>(null);

  // Nguồn sự thật cho attempts (tránh ghi đè lẫn nhau giữa UI và vòng đồng bộ)
  const attemptsRef = useRef<Attempt[]>([]);
  const syncingRef = useRef(false);
  // Tiến độ mới nhất (tránh closure cũ khi bấm nộp liên tiếp)
  const progressRef = useRef<Progress | null>(null);

  const commitAttempts = useCallback(
    async (next: Attempt[]) => {
      attemptsRef.current = next;
      setAttemptsState(next);
      if (studentId) await saveJson(StorageKeys.attempts(studentId), next);
    },
    [studentId],
  );

  // Đọc dữ liệu đã lưu trên máy
  useEffect(() => {
    let cancelled = false;
    if (!studentId) return;
    (async () => {
      const [a, p, list, snap] = await Promise.all([
        loadJson<Assessment>(StorageKeys.assessment),
        loadJson<Progress>(StorageKeys.progress(studentId)),
        loadJson<Attempt[]>(StorageKeys.attempts(studentId)),
        loadJson<WeeklySnapshot>(StorageKeys.snapshot(studentId)),
      ]);
      if (cancelled) return;
      setAssessment(a);
      progressRef.current = p;
      setProgress(p);
      attemptsRef.current = list ?? [];
      setAttemptsState(list ?? []);
      setSnapshot(snap);
      setLoadedFor(studentId);
    })();
    return () => {
      cancelled = true;
    };
  }, [studentId]);

  const downloadAssessment = useCallback(async () => {
    setDownloading(true);
    setDownloadError(null);
    try {
      const a = await api.assessment.getPlacementAssessment();
      await saveJson(StorageKeys.assessment, a);
      setAssessment(a);
    } catch {
      setDownloadError('Chưa tải được bài. Em kiểm tra kết nối mạng rồi thử lại nhé.');
    } finally {
      setDownloading(false);
    }
  }, []);

  // Có mạng mà chưa có đề trên máy → tự tải về; đồng thời lấy điểm tuần gần nhất (nếu có)
  useEffect(() => {
    if (!loaded || !studentId) return;
    const tryFetch = () => {
      if (!isOnline()) return;
      if (!assessment && !downloading) void downloadAssessment();
      if (!snapshot) {
        api.profile
          .getLatestSnapshot(studentId)
          .then(async (s) => {
            if (s) {
              await saveJson(StorageKeys.snapshot(studentId), s);
              setSnapshot(s);
            }
          })
          .catch(() => undefined);
      }
    };
    tryFetch();
    return subscribeNetwork(tryFetch);
  }, [loaded, studentId, assessment, downloading, snapshot, downloadAssessment]);

  const recordAnswer = useCallback(
    async (question: Question, answer: AttemptAnswer, startedAt: string) => {
      if (!studentId || !assessment) throw new Error('Chưa sẵn sàng');
      const prev = progressRef.current ?? { assessmentId: assessment.id, answeredIds: [], difficulty: initialDifficulty() };
      // Chống ghi trùng (bấm nộp 2 lần liên tiếp): câu đã trả lời thì trả lại bài cũ
      if (prev.answeredIds.includes(question.id)) {
        const existing = attemptsRef.current.find((a) => a.questionId === question.id);
        if (existing) return existing;
      }
      const attempt = buildAttempt({ id: newId(), studentId, question, answer, startedAt, submittedAt: new Date().toISOString() });
      const nextAttempts = [...attemptsRef.current, attempt];

      const answeredIds = [...prev.answeredIds, question.id];
      // Độ khó chỉ tính theo câu MCQ/ORDER (design.md mục 3)
      const difficulty =
        (question.type === 'MCQ' || question.type === 'ORDER') && attempt.result
          ? nextDifficulty(prev.difficulty, attempt.result)
          : prev.difficulty;
      const finished = answeredIds.length >= assessment.questions.length;
      const next: Progress = { ...prev, answeredIds, difficulty, finishedAt: finished ? new Date().toISOString() : undefined };

      attemptsRef.current = nextAttempts;
      progressRef.current = next;
      setAttemptsState(nextAttempts);
      setProgress(next);
      // Lưu bài làm và tiến độ cùng lúc: app bị tắt giữa chừng cũng không bị lệch (mất câu hoặc làm lại câu cũ)
      await saveManyJson([
        [StorageKeys.attempts(studentId), nextAttempts],
        [StorageKeys.progress(studentId), next],
      ]);
      return attempt;
    },
    [studentId, assessment],
  );

  /** Gửi hàng đợi + hỏi kết quả chấm. Chỉ chạy khi có mạng. */
  const flush = useCallback(async () => {
    if (syncingRef.current || !isOnline() || !studentId) return;
    const hasWork = attemptsRef.current.some((a) => !a.synced || a.gradingStatus === 'PENDING');
    if (!hasWork) return;
    syncingRef.current = true;
    setSyncing(true);
    try {
      for (const a of attemptsRef.current.filter((x) => !x.synced)) {
        await api.attempts.submitAttempt(a);
        await commitAttempts(attemptsRef.current.map((x) => (x.id === a.id ? { ...x, synced: true } : x)));
      }
      const pendingIds = attemptsRef.current.filter((a) => a.synced && a.gradingStatus === 'PENDING').map((a) => a.id);
      if (pendingIds.length > 0) {
        const updates = await api.attempts.getGradingUpdates(pendingIds);
        if (updates.length > 0) {
          const byId = new Map(updates.map((u) => [u.id, u]));
          await commitAttempts(attemptsRef.current.map((x) => (byId.has(x.id) ? { ...x, ...byId.get(x.id) } : x)));
        }
      }
    } catch {
      // mất mạng giữa chừng: giữ nguyên hàng đợi, lần sau gửi tiếp
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  }, [studentId, commitAttempts]);

  useEffect(() => {
    if (!loaded) return;
    void flush();
    const unsubscribe = subscribeNetwork(() => void flush());
    const timer = setInterval(() => void flush(), SYNC_INTERVAL_MS);
    return () => {
      unsubscribe();
      clearInterval(timer);
    };
  }, [loaded, flush]);

  const unsyncedCount = attempts.filter((a) => !a.synced).length;
  const pendingGradingCount = attempts.filter((a) => a.gradingStatus === 'PENDING').length;

  const value = useMemo<StudentDataValue>(
    () => ({
      loaded,
      assessment,
      downloading,
      downloadError,
      downloadAssessment,
      progress,
      attempts,
      recordAnswer,
      unsyncedCount,
      pendingGradingCount,
      syncing,
      syncNow: () => void flush(),
      snapshot,
    }),
    [loaded, assessment, downloading, downloadError, downloadAssessment, progress, attempts, recordAnswer, unsyncedCount, pendingGradingCount, syncing, flush, snapshot],
  );

  return <StudentDataContext.Provider value={value}>{children}</StudentDataContext.Provider>;
}

export function useStudentData(): StudentDataValue {
  const v = useContext(StudentDataContext);
  if (!v) throw new Error('useStudentData phải nằm trong StudentDataProvider');
  return v;
}
