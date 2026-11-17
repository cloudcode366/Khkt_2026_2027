import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { AttemptAnswer } from '../domain/grading';
import type { Option, Question } from '../domain/types';
import { colors, font, radius, spacing } from '../theme/theme';
import { BigButton, Card, Field } from './ui';

export interface QuestionProps {
  question: Question;
  onSubmit(answer: AttemptAnswer): void;
  submitting?: boolean;
}

export function QuestionHeader({ question }: { question: Question }) {
  return (
    <View style={{ gap: spacing }}>
      {question.passage ? (
        <Card style={{ backgroundColor: '#FBFCFF' }}>
          <Text style={s.passageLabel}>Đoạn đọc</Text>
          <Text style={s.passage}>{question.passage}</Text>
        </Card>
      ) : null}
      <Text style={s.prompt}>{question.prompt}</Text>
    </View>
  );
}

function SkipButton({ onPress, disabled }: { onPress(): void; disabled?: boolean }) {
  return <BigButton label="Bỏ qua câu này" variant="ghost" onPress={onPress} disabled={disabled} />;
}

export function McqQuestion({ question, onSubmit, submitting }: QuestionProps) {
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <View style={{ gap: 12 }}>
      {(question.options ?? []).map((o) => (
        <ChoiceButton key={o.id} option={o} selected={selected === o.id} onPress={() => setSelected(o.id)} />
      ))}
      <BigButton label="Trả lời" onPress={() => selected && onSubmit({ optionId: selected })} disabled={!selected} loading={submitting} />
      <SkipButton onPress={() => onSubmit({})} disabled={submitting} />
    </View>
  );
}

function ChoiceButton({ option, selected, onPress, badge }: { option: Option; selected: boolean; onPress(): void; badge?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [s.choice, selected && s.choiceSelected, pressed && { opacity: 0.85 }]}
    >
      {badge ? (
        <View style={s.badge}>
          <Text style={s.badgeText}>{badge}</Text>
        </View>
      ) : null}
      <Text style={s.choiceText}>{option.text}</Text>
    </Pressable>
  );
}

/** Sắp xếp sự kiện: chạm lần lượt theo thứ tự trước → sau. Chạm lại để bỏ chọn. */
export function OrderQuestion({ question, onSubmit, submitting }: QuestionProps) {
  const items = question.items ?? [];
  const [order, setOrder] = useState<string[]>([]);
  const toggle = (id: string) => setOrder((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const done = order.length === items.length && items.length > 0;
  return (
    <View style={{ gap: 12 }}>
      <Text style={s.helper}>Chạm vào sự kiện xảy ra trước nhất, rồi lần lượt tới sự kiện sau. Chạm lại để bỏ chọn.</Text>
      {items.map((o) => {
        const idx = order.indexOf(o.id);
        return <ChoiceButton key={o.id} option={o} selected={idx >= 0} badge={idx >= 0 ? String(idx + 1) : ' '} onPress={() => toggle(o.id)} />;
      })}
      {order.length > 0 ? <BigButton label="Xếp lại từ đầu" variant="secondary" onPress={() => setOrder([])} /> : null}
      <BigButton label="Trả lời" onPress={() => onSubmit({ order })} disabled={!done} loading={submitting} />
      <SkipButton onPress={() => onSubmit({ order: [] })} disabled={submitting} />
    </View>
  );
}

export function WriteQuestion({ question, onSubmit, submitting }: QuestionProps) {
  const [text, setText] = useState('');
  return (
    <View style={{ gap: 12 }}>
      {question.hint ? <Text style={s.helper}>Gợi ý: {question.hint}</Text> : null}
      <Field
        label="Câu trả lời của em"
        value={text}
        onChangeText={setText}
        multiline
        placeholder="Em viết 2–3 câu nhé…"
        style={{ minHeight: 160, textAlignVertical: 'top', paddingTop: 12 }}
      />
      <BigButton label="Nộp bài" onPress={() => onSubmit({ text: text.trim() })} disabled={text.trim().length === 0} loading={submitting} />
      <SkipButton onPress={() => onSubmit({ text: '' })} disabled={submitting} />
    </View>
  );
}

const s = StyleSheet.create({
  passageLabel: { fontSize: font.small, color: colors.muted, fontWeight: '700' },
  passage: { fontSize: font.body, color: colors.text, lineHeight: font.body * 1.5 },
  prompt: { fontSize: font.heading, fontWeight: '700', color: colors.text, lineHeight: font.heading * 1.35 },
  helper: { fontSize: font.small, color: colors.muted, lineHeight: font.small * 1.4 },
  choice: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: spacing,
    borderRadius: radius,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  choiceSelected: { borderColor: colors.primary, backgroundColor: colors.selected },
  choiceText: { flex: 1, fontSize: font.body, color: colors.text, lineHeight: font.body * 1.35 },
  badge: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontSize: font.body, fontWeight: '700', color: colors.primary },
});
