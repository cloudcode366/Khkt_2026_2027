import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { feedbackFor } from '../components/feedback';
import { McqQuestion, OrderQuestion, QuestionHeader, WriteQuestion } from '../components/questions';
import { RequireStudent } from '../components/RequireStudent';
import { SpeakQuestion } from '../components/SpeakQuestion';
import { BigButton, Body, Card, Notice, ProgressBar, Screen } from '../components/ui';
import type { AttemptAnswer } from '../domain/grading';
import { completedThisWeek, pickPracticeQuestion, showsHintFirst } from '../domain/practice';
import { SKILL_LABELS, type Attempt, type Question } from '../domain/types';
import { useOnline } from '../net/network';
import { PracticeProgress, useStudentData } from '../state/studentData';
import { colors, font } from '../theme/theme';

function pickFrom(p: PracticeProgress | null): Question | null {
  if (!p) return null;
  return pickPracticeQuestion(p.session.questions, p.answeredIds, p.difficulty.level, p.session.focusSkill);
}

function goHome() {
  if (router.canGoBack()) router.back();
  else router.replace('/home');
}

function Practice() {
  const { practice, practiceCompleted, practiceLoading, practiceError, attempts, recordPracticeAnswer, restartPracticeRound, refreshPractice } =
    useStudentData();
  const online = useOnline();
  // Câu đang làm được giữ cố định tới khi nộp: kho câu có thể được tải lại giữa chừng (vừa có mạng) mà không đổi câu.
  const [current, setCurrent] = useState<Question | null>(() => pickFrom(practice));
  const [startedAt, setStartedAt] = useState(() => new Date().toISOString());
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ question: Question; attempt: Attempt; reachedTarget: boolean } | null>(null);
  const [loadingNext, setLoadingNext] = useState(false);

  const nextFrom = async (p: PracticeProgress | null) => {
    let q = pickFrom(p);
    if (!q && p && p.session.questions.length > 0) {
      // Đã làm hết kho: bắt đầu vòng mới (có mạng thì tải kho mới, câu làm lâu nhất được làm lại)
      setLoadingNext(true);
      try {
        q = pickFrom(await restartPracticeRound());
      } finally {
        setLoadingNext(false);
      }
    }
    setCurrent(q);
    setStartedAt(new Date().toISOString());
  };

  if (!practice) {
    return (
      <Screen>
        <Notice text={practiceError ?? 'Bài luyện tập chưa được tải về máy. Em cần có mạng để tải lần đầu nhé.'} tone="error" />
        <BigButton
          label="Tải bài luyện tập"
          loading={practiceLoading}
          disabled={!online}
          onPress={() => void refreshPractice().then((p) => nextFrom(p))}
        />
        <BigButton label="Quay lại" variant="ghost" onPress={goHome} />
      </Screen>
    );
  }

  const { session } = practice;
  const assigned = session.assigned;
  const done = practiceCompleted;
  const extra = done >= assigned;

  const submit = async (answer: AttemptAnswer) => {
    if (!current) return;
    setSubmitting(true);
    try {
      const wasBelow = done < assigned;
      const attempt = await recordPracticeAnswer(current, answer, startedAt);
      const after = completedThisWeek([...attempts, attempt], session.weekStart, session.completed);
      setFeedback({ question: current, attempt, reachedTarget: wasBelow && after >= assigned });
    } finally {
      setSubmitting(false);
    }
  };

  const goNext = () => {
    setFeedback(null);
    void nextFrom(practice);
  };

  const header = (
    <View style={{ gap: 8 }}>
      <Text style={{ fontSize: font.small, color: colors.muted, fontWeight: '600' }}>
        {extra ? `Luyện thêm · tuần này em đã làm ${done} bài` : `Bài luyện tuần này: đã làm ${done}/${assigned}`}
      </Text>
      <ProgressBar value={assigned > 0 ? Math.min(100, (done / assigned) * 100) : 100} color={extra ? colors.success : undefined} />
      {session.focusSkill ? (
        <Text style={{ fontSize: font.small, color: colors.muted }}>Kỹ năng tập trung: {SKILL_LABELS[session.focusSkill]}</Text>
      ) : null}
    </View>
  );

  if (feedback) {
    const fb = feedbackFor(feedback.question, feedback.attempt, online, 'practice');
    return (
      <Screen>
        {header}
        <QuestionHeader question={feedback.question} />
        <Notice text={fb.text} tone={fb.tone} />
        {feedback.reachedTarget ? (
          <Card>
            <Body>Em đã làm xong {assigned} bài luyện của tuần này. Giỏi lắm! 🎉</Body>
            <Body muted>Em có thể luyện thêm nếu muốn, hoặc nghỉ ngơi nhé.</Body>
            <BigButton label="Luyện thêm" onPress={goNext} />
            <BigButton label="Về trang chính" variant="ghost" onPress={goHome} />
          </Card>
        ) : (
          <>
            <BigButton label="Câu tiếp theo →" onPress={goNext} />
            <BigButton label="Nghỉ, về trang chính" variant="ghost" onPress={goHome} />
          </>
        )}
      </Screen>
    );
  }

  if (!current) {
    return (
      <Screen>
        {header}
        <Card>
          <Body>{loadingNext ? 'Đang chuẩn bị câu tiếp theo…' : 'Hiện chưa có câu luyện tập nào. Em quay lại sau nhé.'}</Body>
          <BigButton label="Về trang chính" variant="ghost" onPress={goHome} />
        </Card>
      </Screen>
    );
  }

  const props = { question: current, onSubmit: submit, submitting };
  const hintFirst = showsHintFirst(session.plan?.support) && current.hint;
  return (
    <Screen>
      {header}
      <QuestionHeader question={current} />
      {hintFirst ? <Notice text={`💡 Gợi ý: ${current.hint}`} tone="hint" /> : null}
      {current.type === 'MCQ' ? <McqQuestion key={`${current.id}-${startedAt}`} {...props} /> : null}
      {current.type === 'ORDER' ? <OrderQuestion key={`${current.id}-${startedAt}`} {...props} /> : null}
      {current.type === 'WRITE' ? <WriteQuestion key={`${current.id}-${startedAt}`} {...props} /> : null}
      {current.type === 'SPEAK' ? <SpeakQuestion key={`${current.id}-${startedAt}`} {...props} /> : null}
    </Screen>
  );
}

export default function PracticeRoute() {
  return (
    <RequireStudent>
      <Practice />
    </RequireStudent>
  );
}
