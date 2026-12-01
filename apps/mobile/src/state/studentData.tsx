import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiError, Assessment, GradingUpdate, PracticeSession, RealtimeConnection } from '../api';
import { DifficultyState, initialDifficulty, nextDifficulty } from '../domain/difficulty';
import { AttemptAnswer, buildAttempt } from '../domain/grading';
import { completedThisWeek, mergePracticeSession, PracticeProgress as PracticeProgressOf } from '../domain/practice';
import type { Attempt, Question, WeeklySnapshot } from '../domain/types';
import { isOnline, subscribeNetwork, useOnline } from '../net/network';
import { audioFileExists, deleteAudioFile } from '../storage/audioFiles';
import { loadJson, saveJson, saveManyJson, StorageKeys } from '../storage/storage';
import { useSession } from './session';
import { applyGradingUpdates, applySubmitResults, AudioUpload, audioToUpload, pendingGradingIds, uploadedAudio } from './syncLogic';

export type PracticeProgress = PracticeProgressOf<PracticeSession>;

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

  // ---- Luyện tập (sau bài đầu vào) ----
  /** Phiên luyện tập đã lưu trên máy (null = chưa tải lần nào). */
  practice: PracticeProgress | null;
  /** Số bài đã làm trong tuần của phiên (gồm cả bài chưa gửi). */
  practiceCompleted: number;
  practiceLoading: boolean;
  practiceError: string | null;
  /** Tải lại phiên luyện tập (cần mạng). Trả tiến độ luyện tập mới nhất (kể cả khi tải không được). */
  refreshPractice(): Promise<PracticeProgress | null>;
  /** Hết kho câu: bắt đầu vòng mới (câu làm lâu nhất được làm lại), có mạng thì tải kho mới. Trả tiến độ mới nhất. */
  restartPracticeRound(): Promise<PracticeProgress | null>;
  /** Giống recordAnswer nhưng cho bài luyện tập: cùng đường chấm / lưu / đồng bộ. */
  recordPracticeAnswer(question: Question, answer: AttemptAnswer, startedAt: string): Promise<Attempt>;
}

const StudentDataContext = createContext<StudentDataValue | null>(null);
const SYNC_INTERVAL_MS = 3000;
/** Khi đang có SignalR vẫn hỏi lại kết quả chấm thưa hơn, phòng khi lỡ sự kiện. */
const SAFETY_POLL_MS = 30_000;

function newId(): string {
  return `att-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function StudentDataProvider({ children }: { children: ReactNode }) {
  const { user } = useSession();
  // Chưa đổi mật khẩu lần đầu (K13): server trả 403 cho mọi API dữ liệu → không tải/đồng bộ gì tới khi đổi xong.
  const studentId = user && !user.mustChangePassword ? user.id : null;
  const online = useOnline();

  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const loaded = studentId !== null && loadedFor === studentId;
  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [attempts, setAttemptsState] = useState<Attempt[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [snapshot, setSnapshot] = useState<WeeklySnapshot | null>(null);
  const [practice, setPractice] = useState<PracticeProgress | null>(null);
  const [practiceLoading, setPracticeLoading] = useState(false);
  const [practiceError, setPracticeError] = useState<string | null>(null);
  const practiceRef = useRef<PracticeProgress | null>(null);
  // Mỗi lần mở app tải lại phiên luyện tập một lần (giáo viên có thể vừa duyệt kế hoạch mới)
  const practiceFetchedRef = useRef(false);
  const practiceInFlightRef = useRef(false);

  // Nguồn sự thật cho attempts (tránh ghi đè lẫn nhau giữa UI và vòng đồng bộ)
  const attemptsRef = useRef<Attempt[]>([]);
  const syncingRef = useRef(false);
  // Tiến độ mới nhất (tránh closure cũ khi bấm nộp liên tiếp)
  const progressRef = useRef<Progress | null>(null);
  // Hàng đợi gửi file ghi âm (câu SPEAK)
  const audioQueueRef = useRef<AudioUpload[]>([]);
  const realtimeRef = useRef<RealtimeConnection | null>(null);
  const lastPollRef = useRef(0);
  // Yêu cầu hỏi lại kết quả chấm (SignalR vừa kết nối lại, bấm "Đồng bộ") tới lúc đang đồng bộ dở:
  // giữ lại để lượt sau làm, không bỏ mất.
  const forcePollRef = useRef(false);

  const commitAttempts = useCallback(
    async (next: Attempt[]) => {
      attemptsRef.current = next;
      setAttemptsState(next);
      if (studentId) await saveJson(StorageKeys.attempts(studentId), next);
    },
    [studentId],
  );

  const commitAudioQueue = useCallback(
    async (next: AudioUpload[]) => {
      audioQueueRef.current = next;
      if (studentId) await saveJson(StorageKeys.audioQueue(studentId), next);
    },
    [studentId],
  );

  // Đọc dữ liệu đã lưu trên máy
  useEffect(() => {
    let cancelled = false;
    if (!studentId) return;
    (async () => {
      const [a, p, list, snap, audioQueue, pr] = await Promise.all([
        loadJson<Assessment>(StorageKeys.assessment),
        loadJson<Progress>(StorageKeys.progress(studentId)),
        loadJson<Attempt[]>(StorageKeys.attempts(studentId)),
        loadJson<WeeklySnapshot>(StorageKeys.snapshot(studentId)),
        loadJson<AudioUpload[]>(StorageKeys.audioQueue(studentId)),
        loadJson<PracticeProgress>(StorageKeys.practice(studentId)),
      ]);
      if (cancelled) return;
      setAssessment(a);
      practiceRef.current = pr;
      practiceFetchedRef.current = false;
      setPractice(pr);
      progressRef.current = p;
      setProgress(p);
      attemptsRef.current = list ?? [];
      setAttemptsState(list ?? []);
      // Dọn file ghi âm đã gửi xong còn sót (bản cũ giữ thêm 30 ngày, hoặc app bị tắt giữa lúc xoá).
      // Chỉ xoá file đã có uploadedAt — file chưa gửi luôn được giữ.
      const queue = audioQueue ?? [];
      const done = uploadedAudio(queue);
      done.forEach((e) => deleteAudioFile(e.fileUri));
      audioQueueRef.current = done.length > 0 ? queue.filter((e) => !e.uploadedAt) : queue;
      if (done.length > 0) await saveJson(StorageKeys.audioQueue(studentId), audioQueueRef.current);
      if (cancelled) return;
      setSnapshot(snap);
      setLoadedFor(studentId);
    })();
    return () => {
      cancelled = true;
    };
  }, [studentId]);

  // Chặn tải trùng mà không đưa `downloading` vào deps của effect tự tải (tránh vòng lặp gọi API dồn dập khi lỗi)
  const downloadingRef = useRef(false);
  const downloadAssessment = useCallback(async () => {
    if (downloadingRef.current) return;
    downloadingRef.current = true;
    setDownloading(true);
    setDownloadError(null);
    try {
      const a = await api.assessment.getPlacementAssessment();
      await saveJson(StorageKeys.assessment, a);
      setAssessment(a);
    } catch {
      setDownloadError('Chưa tải được bài. Em kiểm tra kết nối mạng rồi thử lại nhé.');
    } finally {
      downloadingRef.current = false;
      setDownloading(false);
    }
  }, []);

  // Có mạng mà chưa có đề trên máy → tự tải về; đồng thời lấy điểm tuần gần nhất (nếu có).
  // Chỉ thử khi mở app và mỗi lần có mạng lại; lỗi thì để em bấm "Thử lại", không tự gọi lại liên tục.
  useEffect(() => {
    if (!loaded || !studentId) return;
    const tryFetch = () => {
      if (!isOnline()) return;
      if (!assessment) void downloadAssessment();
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
  }, [loaded, studentId, assessment, snapshot, downloadAssessment]);

  /**
   * Chấm (nếu được) + thêm bài làm vào danh sách + hàng đợi ghi âm (câu SPEAK). Trả các khoá cần lưu để người gọi ghi
   * cùng một lần với tiến độ của mình. Dùng chung cho bài đầu vào và luyện tập (cùng đường chấm / đồng bộ).
   */
  const appendAttempt = useCallback((sid: string, question: Question, answer: AttemptAnswer, startedAt: string) => {
    const attempt = buildAttempt({ id: newId(), studentId: sid, question, answer, startedAt, submittedAt: new Date().toISOString() });
    const nextAttempts = [...attemptsRef.current, attempt];
    // Câu nói: giữ file ghi âm trên máy tới khi gửi được lên server
    const audioUri = attempt.answer.audioUri;
    const nextAudio =
      question.type === 'SPEAK' && audioUri && attempt.gradingStatus === 'PENDING'
        ? [...audioQueueRef.current, { attemptId: attempt.id, fileUri: audioUri }]
        : audioQueueRef.current;
    attemptsRef.current = nextAttempts;
    audioQueueRef.current = nextAudio;
    setAttemptsState(nextAttempts);
    const entries: [string, unknown][] = [
      [StorageKeys.attempts(sid), nextAttempts],
      [StorageKeys.audioQueue(sid), nextAudio],
    ];
    return { attempt, entries };
  }, []);

  const recordAnswer = useCallback(
    async (question: Question, answer: AttemptAnswer, startedAt: string) => {
      if (!studentId || !assessment) throw new Error('Chưa sẵn sàng');
      const prev = progressRef.current ?? { assessmentId: assessment.id, answeredIds: [], difficulty: initialDifficulty() };
      // Chống ghi trùng (bấm nộp 2 lần liên tiếp): câu đã trả lời thì trả lại bài cũ
      if (prev.answeredIds.includes(question.id)) {
        const existing = attemptsRef.current.find((a) => a.questionId === question.id);
        if (existing) return existing;
      }
      const { attempt, entries } = appendAttempt(studentId, question, answer, startedAt);

      const answeredIds = [...prev.answeredIds, question.id];
      // Độ khó chỉ tính theo câu MCQ/ORDER (design.md mục 3)
      const difficulty =
        (question.type === 'MCQ' || question.type === 'ORDER') && attempt.result
          ? nextDifficulty(prev.difficulty, attempt.result)
          : prev.difficulty;
      const finished = answeredIds.length >= assessment.questions.length;
      const next: Progress = { ...prev, answeredIds, difficulty, finishedAt: finished ? new Date().toISOString() : undefined };

      progressRef.current = next;
      setProgress(next);
      // Lưu bài làm, tiến độ và hàng đợi ghi âm cùng lúc: app bị tắt giữa chừng cũng không bị lệch
      await saveManyJson([...entries, [StorageKeys.progress(studentId), next]]);
      return attempt;
    },
    [studentId, assessment, appendAttempt],
  );

  const commitPractice = useCallback(
    async (next: PracticeProgress) => {
      practiceRef.current = next;
      setPractice(next);
      if (studentId) await saveJson(StorageKeys.practice(studentId), next);
    },
    [studentId],
  );

  const refreshPractice = useCallback(async () => {
    if (!studentId || practiceInFlightRef.current) return practiceRef.current;
    practiceInFlightRef.current = true;
    setPracticeLoading(true);
    setPracticeError(null);
    try {
      const session = await api.practice.getSession();
      await commitPractice(mergePracticeSession(practiceRef.current, session, new Date().toISOString()));
      practiceFetchedRef.current = true;
    } catch {
      setPracticeError('Chưa tải được bài luyện tập. Em kiểm tra kết nối mạng rồi thử lại nhé.');
    } finally {
      practiceInFlightRef.current = false;
      setPracticeLoading(false);
    }
    return practiceRef.current;
  }, [studentId, commitPractice]);

  const restartPracticeRound = useCallback(async () => {
    const prev = practiceRef.current;
    if (prev) await commitPractice({ ...prev, answeredIds: [] });
    if (isOnline()) await refreshPractice();
    return practiceRef.current;
  }, [commitPractice, refreshPractice]);

  const recordPracticeAnswer = useCallback(
    async (question: Question, answer: AttemptAnswer, startedAt: string) => {
      const prev = practiceRef.current;
      if (!studentId || !prev) throw new Error('Chưa sẵn sàng');
      // Chống ghi trùng (bấm nộp 2 lần liên tiếp): câu vừa trả lời trong vòng này thì trả lại bài cũ
      if (prev.answeredIds.includes(question.id)) {
        const existing = [...attemptsRef.current].reverse().find((a) => a.questionId === question.id);
        if (existing) return existing;
      }
      const { attempt, entries } = appendAttempt(studentId, question, answer, startedAt);
      // Độ khó chỉ tính theo câu MCQ/ORDER, giống bài đầu vào
      const difficulty =
        (question.type === 'MCQ' || question.type === 'ORDER') && attempt.result ? nextDifficulty(prev.difficulty, attempt.result) : prev.difficulty;
      const next: PracticeProgress = { ...prev, answeredIds: [...prev.answeredIds, question.id], difficulty };
      practiceRef.current = next;
      setPractice(next);
      await saveManyJson([...entries, [StorageKeys.practice(studentId), next]]);
      return attempt;
    },
    [studentId, appendAttempt],
  );

  // Xong bài đầu vào + có mạng → tải phiên luyện tập (mỗi lần mở app một lần; chưa tải được thì thử lại khi có mạng)
  const placementDone = !!progress?.finishedAt;
  useEffect(() => {
    if (!loaded || !placementDone) return;
    const tryFetch = () => {
      if (!isOnline() || practiceFetchedRef.current) return;
      void refreshPractice();
    };
    tryFetch();
    return subscribeNetwork(tryFetch);
  }, [loaded, placementDone, refreshPractice]);

  const applyUpdates = useCallback(
    async (updates: GradingUpdate[]) => {
      const next = applyGradingUpdates(attemptsRef.current, updates);
      if (next !== attemptsRef.current) await commitAttempts(next);
    },
    [commitAttempts],
  );

  /**
   * Gửi file ghi âm đang chờ. File giữ trên máy tới khi server nhận; nhận xong thì xoá ngay (server lưu 30 ngày, K9).
   * Thứ tự: đánh dấu uploadedAt (lưu) → xoá file → bỏ khỏi hàng đợi. App bị tắt giữa chừng thì lần mở sau dọn tiếp.
   */
  const uploadAudios = useCallback(async () => {
    for (const entry of audioToUpload(audioQueueRef.current, attemptsRef.current)) {
      if (audioFileExists(entry.fileUri)) {
        try {
          await api.attempts.uploadAudio(entry.attemptId, entry.fileUri);
          const uploadedAt = new Date().toISOString();
          await commitAudioQueue(audioQueueRef.current.map((e) => (e.attemptId === entry.attemptId ? { ...e, uploadedAt } : e)));
          deleteAudioFile(entry.fileUri);
          await commitAudioQueue(audioQueueRef.current.filter((e) => e.attemptId !== entry.attemptId));
          continue;
        } catch (e) {
          console.warn('[upload] chưa gửi được ghi âm', entry.attemptId, String(e));
          // Lỗi mạng / server: giữ lại, lần sau gửi tiếp. Server từ chối (400/404): thôi gửi.
          if (!(e instanceof ApiError && e.kind === 'VALIDATION')) throw e;
        }
      }
      // File đã mất hoặc server từ chối: bỏ khỏi hàng đợi; không còn file để chấm → báo thầy cô xem lại
      // thay vì để màn hình treo ở "Đang chấm…"
      deleteAudioFile(entry.fileUri);
      await commitAudioQueue(audioQueueRef.current.filter((e) => e.attemptId !== entry.attemptId));
      await commitAttempts(
        attemptsRef.current.map((x) => (x.id === entry.attemptId && x.gradingStatus === 'PENDING' ? { ...x, gradingStatus: 'NEEDS_REVIEW' } : x)),
      );
    }
  }, [commitAttempts, commitAudioQueue]);

  /**
   * Gửi hàng đợi (theo lô) + gửi ghi âm + hỏi kết quả chấm. Chỉ chạy khi có mạng.
   * Có SignalR thì kết quả chấm tự về; chỉ hỏi lại khi vừa kết nối (forcePoll), khi không có SignalR, hoặc định kỳ thưa.
   */
  const flush = useCallback(
    async (forcePoll = false) => {
      if (forcePoll) forcePollRef.current = true;
      if (syncingRef.current || !isOnline() || !studentId) return;
      const hasWork =
        attemptsRef.current.some((a) => !a.synced || a.gradingStatus === 'PENDING') || audioQueueRef.current.some((e) => !e.uploadedAt);
      if (!hasWork) {
        forcePollRef.current = false;
        return;
      }
      syncingRef.current = true;
      setSyncing(true);
      try {
        const unsynced = attemptsRef.current.filter((x) => !x.synced);
        if (unsynced.length > 0) {
          const results = await api.attempts.submitBatch(unsynced);
          await commitAttempts(applySubmitResults(attemptsRef.current, results));
        }
        await uploadAudios();
        const pendingIds = pendingGradingIds(attemptsRef.current);
        const realtimeUp = realtimeRef.current?.isConnected() ?? false;
        const due = Date.now() - lastPollRef.current >= SAFETY_POLL_MS;
        if (pendingIds.length > 0 && (forcePollRef.current || !realtimeUp || due)) {
          lastPollRef.current = Date.now();
          await applyUpdates(await api.attempts.getGradingUpdates(pendingIds));
          forcePollRef.current = false;
        }
      } catch {
        // mất mạng giữa chừng: giữ nguyên hàng đợi, lần sau gửi tiếp
      } finally {
        syncingRef.current = false;
        setSyncing(false);
      }
    },
    [studentId, commitAttempts, uploadAudios, applyUpdates],
  );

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

  // Nhận kết quả chấm qua SignalR khi có mạng. Mỗi lần kết nối (lại) thì hỏi bù các bài còn PENDING.
  const flushRef = useRef(flush);
  const applyUpdatesRef = useRef(applyUpdates);
  useEffect(() => {
    flushRef.current = flush;
    applyUpdatesRef.current = applyUpdates;
  }, [flush, applyUpdates]);
  useEffect(() => {
    if (!loaded || !online || !studentId) return;
    const conn = api.realtime.connect({
      onGradingUpdated: (u) => void applyUpdatesRef.current([u]),
      onConnected: () => void flushRef.current(true),
    });
    realtimeRef.current = conn;
    return () => {
      realtimeRef.current = null;
      void conn.stop();
    };
  }, [loaded, online, studentId]);

  const unsyncedCount = attempts.filter((a) => !a.synced).length;
  const practiceCompleted = practice ? completedThisWeek(attempts, practice.session.weekStart, practice.session.completed) : 0;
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
      syncNow: () => void flush(true),
      snapshot,
      practice,
      practiceCompleted,
      practiceLoading,
      practiceError,
      refreshPractice,
      restartPracticeRound,
      recordPracticeAnswer,
    }),
    [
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
      flush,
      snapshot,
      practice,
      practiceCompleted,
      practiceLoading,
      practiceError,
      refreshPractice,
      restartPracticeRound,
      recordPracticeAnswer,
    ],
  );

  return <StudentDataContext.Provider value={value}>{children}</StudentDataContext.Provider>;
}

export function useStudentData(): StudentDataValue {
  const v = useContext(StudentDataContext);
  if (!v) throw new Error('useStudentData phải nằm trong StudentDataProvider');
  return v;
}
