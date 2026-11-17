import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { McqQuestion, OrderQuestion, QuestionHeader, WriteQuestion } from '../components/questions';
import { RequireStudent } from '../components/RequireStudent';
import { SpeakQuestion } from '../components/SpeakQuestion';
import { BigButton, Body, Card, Notice, ProgressBar, Screen } from '../components/ui';
import { initialDifficulty, pickNextQuestion } from '../domain/difficulty';
import type { AttemptAnswer } from '../domain/grading';
import type { Attempt, Question } from '../domain/types';
import { useOnline } from '../net/network';
import { useStudentData } from '../state/studentData';
import { colors, font } from '../theme/theme';

const PRAISES = ['Chính xác! Giỏi lắm! 🎉', 'Đúng rồi! Em làm tốt lắm! ⭐', 'Tuyệt vời! Đúng rồi! 👏'];

/** Lời nhắn sau mỗi câu. KHÔNG hiện mã/tên loại lỗi cho học sinh. */
function feedbackFor(q: Question, a: Attempt, online: boolean): { tone: 'success' | 'hint'; text: string } {
  const skipped = a.errorCodes.includes('D1');
  if (q.type === 'WRITE' || q.type === 'SPEAK') {
    if (skipped) return { tone: 'hint', text: 'Không sao, mình sang câu tiếp nhé.' };
    return {
      tone: 'success',
      text: `Bài của em đã được lưu trên máy. ${online ? 'Thầy cô và máy sẽ chấm, em xem kết quả ở cuối bài nhé.' : 'Khi có mạng, bài sẽ tự gửi đi để chấm.'}`,
    };
  }
  if (a.correct) return { tone: 'success', text: PRAISES[a.questionId.length % PRAISES.length] };
  if (skipped) return { tone: 'hint', text: 'Không sao, mình sang câu tiếp nhé.' };
  const rushed = a.errorCodes.includes('D2') ? ' Lần sau em đọc chậm lại một chút nhé.' : '';
  return { tone: 'hint', text: `💡 ${q.hint ?? 'Em đọc lại đề thêm một lần nữa nhé.'}${rushed}` };
}

function Assessment() {
  const { assessment, progress, recordAnswer } = useStudentData();
  const online = useOnline();
  const [startedAt, setStartedAt] = useState(() => new Date().toISOString());
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ question: Question; attempt: Attempt } | null>(null);

  const current = useMemo(() => {
    if (!assessment) return null;
    const level = progress?.difficulty.level ?? initialDifficulty().level;
    return pickNextQuestion(assessment.questions, progress?.answeredIds ?? [], level);
  }, [assessment, progress]);

  if (!assessment) {
    return (
      <Screen>
        <Notice text="Bài chưa được tải về máy. Em quay lại và tải bài khi có mạng nhé." tone="error" />
        <BigButton label="Quay lại" onPress={() => router.back()} />
      </Screen>
    );
  }

  const total = assessment.questions.length;
  const answered = progress?.answeredIds.length ?? 0;

  const submit = async (answer: AttemptAnswer) => {
    if (!current) return;
    setSubmitting(true);
    try {
      const attempt = await recordAnswer(current, answer, startedAt);
      setFeedback({ question: current, attempt });
    } finally {
      setSubmitting(false);
    }
  };

  const goNext = () => {
    setFeedback(null);
    setStartedAt(new Date().toISOString());
    if (!current) router.replace('/summary');
  };

  const header = (
    <View style={{ gap: 8 }}>
      <Text style={{ fontSize: font.small, color: colors.muted, fontWeight: '600' }}>
        Câu {Math.min(answered + (feedback ? 0 : 1), total)}/{total}
      </Text>
      <ProgressBar value={(answered / total) * 100} />
    </View>
  );

  if (feedback) {
    const fb = feedbackFor(feedback.question, feedback.attempt, online);
    return (
      <Screen>
        {header}
        <QuestionHeader question={feedback.question} />
        <Notice text={fb.text} tone={fb.tone} />
        <BigButton label={current ? 'Câu tiếp theo →' : 'Xem kết quả'} onPress={goNext} />
      </Screen>
    );
  }

  if (!current) {
    return (
      <Screen>
        <Card>
          <Body>Em đã làm xong tất cả các câu! 🎉</Body>
          <BigButton label="Xem kết quả" onPress={() => router.replace('/summary')} />
        </Card>
      </Screen>
    );
  }

  const props = { question: current, onSubmit: submit, submitting };
  return (
    <Screen>
      {header}
      <QuestionHeader question={current} />
      {current.type === 'MCQ' ? <McqQuestion key={current.id} {...props} /> : null}
      {current.type === 'ORDER' ? <OrderQuestion key={current.id} {...props} /> : null}
      {current.type === 'WRITE' ? <WriteQuestion key={current.id} {...props} /> : null}
      {current.type === 'SPEAK' ? <SpeakQuestion key={current.id} {...props} /> : null}
    </Screen>
  );
}

export default function AssessmentRoute() {
  return (
    <RequireStudent>
      <Assessment />
    </RequireStudent>
  );
}
