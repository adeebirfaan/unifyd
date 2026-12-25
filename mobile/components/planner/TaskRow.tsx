import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/AppText';

import { priorityPalette, radius, spacing, typography } from '@/constants/theme';
import { dueText } from '@/components/planner/dueText';
import { SubjectDueLine } from '@/components/planner/SubjectDueLine';
import type { TaskRecord } from '@/lib/tasks';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

/**
 * One compact task row in a grouped card, as Wallet's Recent expenses rows: `first` and `last` round the card,
 * and a hairline separates rows. The leading circle keeps the Planner's existing complete/reopen action; the rest
 * of the row opens the task. Two lines only (2026-12-06, fewer words): the title, then "subject · Due tomorrow, 5:00 pm".
 * Overdue and due-today are written in that line (never colour alone); priority is a thin strip on the left edge
 * (red High, amber Medium, grey Low) and is read aloud. Completed shows only in the full list.
 */
export function TaskRow({ task, now, first = true, last = true, busy, disabled, onOpen, onToggle }: {
  task: TaskRecord; now: Date; first?: boolean; last?: boolean; busy: boolean; disabled: boolean; onOpen: () => void; onToggle: () => void;
}) {
  const { tokens } = useAppearance();
  const { language, t } = useI18n();
  const completed = task.status === 'completed';
  const { text: due, urgency: rawUrgency } = dueText(task, now, language, t);
  const urgency = completed ? null : rawUrgency;
  const priority = t(`task.${task.priority}`);
  const status = completed ? t('task.completed') : null;
  const dueColour = urgency === 'overdue' ? tokens.cardErrorText : urgency === 'today' ? tokens.cardWarningText : tokens.cardMutedText;
  const strip = priorityPalette[task.priority];

  return <View testID={`task-row-${task.id}`} style={[styles.row, { backgroundColor: tokens.cardBackground, borderColor: tokens.border },
    first ? styles.first : { borderTopWidth: StyleSheet.hairlineWidth }, last && styles.last]}>
    <View style={[styles.strip, { backgroundColor: strip }, completed && styles.faded]} />
    <Pressable accessibilityRole="button" accessibilityLabel={t(completed ? 'task.reopenLabel' : 'task.completeLabel', { title: task.title })}
      accessibilityState={{ disabled, busy }} disabled={disabled} onPress={onToggle} style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}>
      {busy ? <ActivityIndicator color={tokens.brandCyan} />
        : <Ionicons name={completed ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={completed ? tokens.brandCyan : tokens.cardMutedText} />}
    </Pressable>
    <Pressable accessibilityRole="button" onPress={onOpen}
      accessibilityLabel={`${t('task.open', { title: task.title })}. ${[task.subject, due, t('studies.priorityA11y', { priority }), status].filter(Boolean).join(', ')}`}
      style={({ pressed }) => [styles.main, pressed && styles.pressed]}>
      <View style={styles.content}>
        <Text style={[styles.title, { color: tokens.cardText }, completed && styles.done]} numberOfLines={1}>{task.title}</Text>
        <SubjectDueLine subject={task.subject} due={status ?? due} style={[styles.meta, { color: tokens.cardMutedText }]}
          dueStyle={{ color: completed ? tokens.cardMutedText : dueColour, fontWeight: urgency ? '600' : '400' }} />
      </View>
      <Ionicons name="chevron-forward" size={18} color={tokens.cardMutedText} />
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', paddingLeft: spacing.space1, paddingRight: spacing.space3, borderLeftWidth: 1, borderRightWidth: 1 },
  first: { borderTopWidth: 1, borderTopLeftRadius: radius.radiusLg, borderTopRightRadius: radius.radiusLg },
  last: { borderBottomWidth: 1, borderBottomLeftRadius: radius.radiusLg, borderBottomRightRadius: radius.radiusLg },
  toggle: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  main: { flex: 1, minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: spacing.space2, paddingVertical: spacing.space3 },
  pressed: { opacity: 0.7 },
  content: { flex: 1, minWidth: 0, gap: 2 },
  title: { ...typography.body, fontWeight: '600' }, done: { textDecorationLine: 'line-through' },
  meta: { ...typography.label },
  strip: { position: 'absolute', left: 0, top: spacing.space3, bottom: spacing.space3, width: 3, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  faded: { opacity: 0.4 },
});
