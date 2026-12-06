import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import type React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/AppText';

import { Screen } from '@/components/Screen';
import { PrimaryButton } from '@/components/auth/PrimaryButton';
import { ConfirmDialog } from '@/components/finance/ConfirmDialog';
import { dueText } from '@/components/planner/dueText';
import { TaskLoadCard } from '@/components/planner/TaskPage';
import { priorityPalette, radius, spacing, typography } from '@/constants/theme';
import { useTaskRecord } from '@/hooks/useTaskRecord';
import { isReminderOffset, reminderLabelKey } from '@/lib/reminderMath';
import { formatTaskDeadline } from '@/lib/tasks';
import { supabase } from '@/lib/supabase';
import { syncTaskReminders } from '@/lib/taskReminders';
import { useAuth } from '@/providers/AuthProvider';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

/**
 * One task (refined 2026-12-06, matching Expense details): Edit at the top right, a centred summary (status icon, title,
 * subject, then due / priority / reminder chips with the full date under them), the note in its own card, one main
 * action (Mark completed or Reopen), and a quiet Delete at the end that still asks first (the shared `ConfirmDialog`).
 * Queries, reminder syncing and the routes back to Studies are unchanged.
 */
export default function TaskDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { state, task, reload } = useTaskRecord(typeof id === 'string' ? id : undefined);
  const { session } = useAuth();
  const { tokens } = useAppearance();
  const { language, t } = useI18n();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<'status' | 'delete' | null>(null);

  async function toggleComplete() {
    if (!task || !session || busy) return;
    setBusy(true);
    setActionError(null);
    const completing = task.status !== 'completed';
    try {
      const { data, error } = await supabase.from('tasks').update({
        status: completing ? 'completed' : 'pending',
        completed_at: completing ? new Date().toISOString() : null,
      }).eq('id', task.id).eq('user_id', session.user.id).select('id').maybeSingle();
      if (error || !data) { setActionError('status'); return; }
      const result = task.reminder_offset_minutes != null
        ? await syncTaskReminders(session.user.id, language, !completing) : 'ok';
      router.replace({ pathname: '/(tabs)/planner', params: { statusChanged: completing ? 'completed' : 'reopened', reminderIssue: result === 'ok' || (completing && result === 'unsupported') ? '' : completing ? 'updateError' : result } });
    } catch { setActionError('status'); }
    finally { setBusy(false); }
  }

  async function deleteTask() {
    if (!task || !session || busy) return;
    setBusy(true);
    setActionError(null);
    try {
      const { data, error } = await supabase.from('tasks').delete().eq('id', task.id).eq('user_id', session.user.id).select('id').maybeSingle();
      if (error || !data) { setActionError('delete'); return; }
      const reminderResult = task.reminder_offset_minutes != null
        ? await syncTaskReminders(session.user.id, language) : 'ok';
      setConfirm(false);
      router.replace({ pathname: '/(tabs)/planner', params: { deleted: '1', reminderIssue: reminderResult === 'ok' || reminderResult === 'unsupported' ? '' : 'updateError' } });
    } catch { setActionError('delete'); }
    finally { setBusy(false); }
  }

  const card = [styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }];
  const chip = (icon: React.ComponentProps<typeof Ionicons>['name'], text: string, colour: string, testID?: string, tintText = false) => <View testID={testID} style={[styles.chip, { backgroundColor: tokens.cardElevated }]}>
    <Ionicons name={icon} size={15} color={colour} /><Text style={[styles.chipText, { color: tintText ? colour : tokens.cardText }]} numberOfLines={1}>{text}</Text>
  </View>;
  const completed = task?.status === 'completed';
  const due = task ? dueText(task, new Date(), language, t) : null;
  const dueColour = !completed && due?.urgency === 'overdue' ? tokens.cardErrorText : !completed && due?.urgency === 'today' ? tokens.cardWarningText : tokens.brandCyan;
  const priorityColour = task ? priorityPalette[task.priority] : tokens.brandCyan;

  return <Screen>
    <View style={styles.topRow}>
      <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('common.back')} style={styles.back}><Ionicons name="arrow-back" size={22} color={tokens.screenText} /></Pressable>
      {state === 'ready' && task && <Pressable testID="task-edit" accessibilityRole="button" accessibilityLabel={t('task.edit')} disabled={busy}
        onPress={() => router.push({ pathname: '/edit-task', params: { id: task.id } })} style={({ pressed }) => [styles.textAction, pressed && styles.pressed]}>
        <Ionicons name="create-outline" size={18} color={tokens.pageAccent} /><Text style={[styles.textActionLabel, { color: tokens.pageAccent }]}>{t('expense.editShort')}</Text>
      </Pressable>}
    </View>
    <Text accessibilityRole="header" style={[styles.heading, { color: tokens.screenText }]}>{t('task.detail')}</Text>
    {state === 'ready' && task && due ? <>
      <View testID="task-summary" style={[card, styles.hero]}>
        <View style={[styles.iconWrap, { backgroundColor: tokens.cardElevated }]}>
          <Ionicons name={completed ? 'checkmark-circle' : 'document-text-outline'} size={28} color={tokens.brandCyan} />
        </View>
        <Text style={[styles.title, { color: tokens.cardText }, completed && styles.done]}>{task.title}</Text>
        {!!task.subject && <Text style={[styles.subject, { color: tokens.cardMutedText }]}>{task.subject}</Text>}
        <View style={styles.chips}>
          {completed ? chip('checkmark-done-outline', t('task.completed'), tokens.brandCyan, 'task-status')
            : chip(due.urgency === 'overdue' ? 'alert-circle-outline' : 'calendar-outline', due.text, dueColour, 'task-due', dueColour !== tokens.brandCyan)}
          {chip('flag', t('studies.priorityA11y', { priority: t(`task.${task.priority}`) }), priorityColour, 'task-priority')}
          {chip('notifications-outline', t(reminderLabelKey(isReminderOffset(task.reminder_offset_minutes) ? task.reminder_offset_minutes : null)), tokens.brandCyan, 'task-reminder')}
        </View>
        {task.deadline ? <Text style={[styles.fullDate, { color: tokens.cardMutedText }]}>{formatTaskDeadline(task.deadline, language)}</Text> : null}
      </View>
      {task.description?.trim() ? <View style={card}>
        <Text style={[styles.label, { color: tokens.cardMutedText }]}>{t('task.notes')}</Text>
        <Text style={[styles.noteText, { color: tokens.cardText }]}>{task.description.trim()}</Text>
      </View> : null}
      {actionError === 'status' && <Text style={[styles.error, { color: tokens.errorText }]} accessibilityRole="alert">{t('task.statusError')}</Text>}
      <View style={styles.main}>
        <PrimaryButton onPress={() => { void toggleComplete(); }} disabled={busy}>{completed ? t('task.reopen') : t('task.markComplete')}</PrimaryButton>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t('task.delete')} disabled={busy} onPress={() => { setActionError(null); setConfirm(true); }}
        style={({ pressed }) => [styles.delete, pressed && styles.pressed]}>
        <Ionicons name="trash-outline" size={18} color={tokens.errorText} /><Text style={[styles.deleteText, { color: tokens.errorText }]}>{t('task.delete')}</Text>
      </Pressable>
      <ConfirmDialog testID="task-delete-dialog" visible={confirm} busy={busy} destructive error={actionError === 'delete' ? t('task.deleteError') : null}
        title={t('task.deleteConfirm')} body={t('task.deleteBody', { title: task.title })} confirmLabel={t('task.delete')} cancelLabel={t('task.cancel')}
        onConfirm={() => { void deleteTask(); }} onCancel={() => { if (!busy) setConfirm(false); }} />
    </> : <TaskLoadCard state={state === 'ready' ? 'error' : state} onRetry={() => { void reload(); }} />}
  </Screen>;
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.space3 },
  back: { width: 44, height: 44, justifyContent: 'center' },
  textAction: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.space1, paddingHorizontal: spacing.space2 },
  textActionLabel: { ...typography.body, fontWeight: '600' }, pressed: { opacity: 0.6 },
  heading: { ...typography.screenTitle, marginBottom: spacing.space5 },
  card: { borderWidth: 1, borderRadius: radius.radiusLg, padding: spacing.space5, gap: spacing.space2, marginBottom: spacing.space3 },
  hero: { alignItems: 'center', gap: spacing.space2, paddingVertical: spacing.space6 },
  iconWrap: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.space1 },
  title: { ...typography.sectionTitle, fontSize: 22, lineHeight: 29, textAlign: 'center' }, done: { textDecorationLine: 'line-through' },
  subject: { ...typography.body, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.space2, marginTop: spacing.space2 },
  chip: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: spacing.space1, borderRadius: radius.radiusFull, paddingHorizontal: spacing.space3, maxWidth: '100%' },
  chipText: { ...typography.label, fontWeight: '600', flexShrink: 1 },
  fullDate: { ...typography.label, textAlign: 'center' },
  label: { ...typography.label }, noteText: { ...typography.body, lineHeight: 23 },
  error: { ...typography.label, marginBottom: spacing.space2 },
  main: { marginTop: spacing.space3 },
  delete: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.space2, alignSelf: 'center', paddingHorizontal: spacing.space4, marginTop: spacing.space3 },
  deleteText: { ...typography.body, fontWeight: '600' },
});
