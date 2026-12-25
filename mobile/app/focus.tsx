import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { buttonStyle } from '@/components/AppButton';
import { Text } from '@/components/AppText';

import { Screen } from '@/components/Screen';
import { ConfirmDialog } from '@/components/finance/ConfirmDialog';
import { FocusReflectionCard } from '@/components/focus/FocusCompanion';
import { FocusDial } from '@/components/focus/FocusDial';
import { useDurationText } from '@/components/focus/FocusInsightCards';
import { FocusPickerSheet } from '@/components/focus/FocusPickerSheet';
import type { FocusPickerOption } from '@/components/focus/FocusPickerSheet';
import { FocusSetup } from '@/components/focus/FocusSetup';
import { TaskPageHeader } from '@/components/planner/TaskPage';
import type { TranslationKey } from '@/constants/i18n';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { useFocusEffect } from '@/hooks/useFocusEffect';
import { useFocusSession } from '@/hooks/useFocusSession';
import { loadFocusRecords } from '@/lib/focusHistory';
import { insightsFetchSince, mergeFocusRecords, recordFromBlock, summarizeFocus } from '@/lib/focusInsights';
import type { FocusRecord } from '@/lib/focusInsights';
import { loadFocusBlocks } from '@/lib/focusStorage';
import type { FocusReflection } from '@/lib/focusStorage';
import { GENERAL_STUDY, MIN_PARTIAL_FOCUS_MS, elapsedMs, hasActiveBlock, nextBreak, phaseLengthMs } from '@/lib/focusTimer';
import type { FocusNotice } from '@/lib/focusTimer';
import { getFocusSyncStatus, onFocusSyncChange, saveFocusReflection, subscribeFocusSync, syncFocusRounds } from '@/lib/focusSync';
import type { FocusSyncStatus } from '@/lib/focusSync';
import { loadStudentCourses, readSemesterChoice, taskSubject } from '@/lib/semesterCourses';
import type { StudentSemesterCourse } from '@/lib/semesterCourses';
import { supabase } from '@/lib/supabase';
import { formatTaskDeadline } from '@/lib/tasks';
import { useAuth } from '@/providers/AuthProvider';
import { OnShadeAppearance, useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

type Loadable<T> = { state: 'loading' } | { state: 'error' } | { state: 'ready'; value: T };
type OpenTask = { id: string; title: string; subject: string; deadline: string; status: string };
const GENERAL = 'general';
/** How long a Focus notice stays (the Finance toast's longer time). */
const NOTICE_MS = 4000;
const NO_TASK = 'none';
const NOTICE_TEXT: Record<Exclude<FocusNotice, null>, TranslationKey> = {
  focusDone: 'focus.noticeFocusDone', breakDone: 'focus.noticeBreakDone', partialKept: 'focus.noticePartial', discarded: 'focus.noticeDiscarded',
};

/** One quiet line about where kept rounds are: on this device only, being saved, refused, or synced to the account. */
function syncLine(sync: FocusSyncStatus): { icon: 'cloud-upload-outline' | 'cloud-offline-outline' | 'alert-circle-outline' | 'cloud-done-outline'; key: TranslationKey; count?: number } | null {
  if (sync.rejected > 0) return { icon: 'alert-circle-outline', key: sync.rejected === 1 ? 'focus.syncRejectedOne' : 'focus.syncRejectedMany', count: sync.rejected };
  if (sync.pending > 0 && sync.syncing) return { icon: 'cloud-upload-outline', key: 'focus.syncing' };
  if (sync.pending > 0) return { icon: 'cloud-offline-outline', key: sync.pending === 1 ? 'focus.syncPendingOne' : 'focus.syncPendingMany', count: sync.pending };
  if (sync.syncedThisSession) return { icon: 'cloud-done-outline', key: 'focus.synced' };
  return null;
}

/**
 * Unifyd Focus (Phase 2): a Pomodoro-style timer opened from Planner. The timer itself lives in `lib/focusTimer.ts`
 * (timestamps, not ticks) and is restored from the device by `useFocusSession`, so leaving the screen, locking the
 * phone, or restarting the app never resets it. Subject and task are optional read-only links to the student's own
 * semester subjects and open tasks; the timer never changes a task. Finished blocks are kept on the device for syncing.
 */
export default function FocusScreen() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const { tokens } = useAppearance();
  const { language, t } = useI18n();
  const { width } = useWindowDimensions();
  const { snapshot, dispatch, catchUp, saveFailed, alertResult, lastCompleted } = useFocusSession(userId, language);
  const sync = useSyncExternalStore(subscribeFocusSync, () => getFocusSyncStatus(userId));
  // The dialog keeps its last content while it fades out; `confirmOpen` alone shows or hides it.
  const [confirm, setConfirm] = useState<{ kind: 'reset' } | { kind: 'end'; keptMinutes: number | null }>({ kind: 'reset' });
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [picker, setPicker] = useState<'subject' | 'task' | null>(null);
  const [courses, setCourses] = useState<Loadable<StudentSemesterCourse[]>>({ state: 'loading' });
  const [tasks, setTasks] = useState<Loadable<OpenTask[]>>({ state: 'loading' });
  const [allTasks, setAllTasks] = useState(false);
  // Which completed round's reflection was answered or skipped. (Poof and its suggestion were removed from Focus on
  // 2026-12-06, owner decision; suggestions stay on Focus insights.)
  const [reflected, setReflected] = useState<{ id: string; answered: boolean } | null>(null);
  // Recorded rounds (synced and on this device) for the progress card under the timer.
  const [records, setRecords] = useState<Loadable<FocusRecord[]>>({ state: 'loading' });
  const request = useRef(0);
  const duration = useDurationText();

  const loadLinks = useCallback(async () => {
    const version = ++request.current;
    setCourses({ state: 'loading' });
    setTasks({ state: 'loading' });
    if (!userId) { setCourses({ state: 'error' }); setTasks({ state: 'error' }); return; }
    const [courseResult, taskResult] = await Promise.allSettled([
      readSemesterChoice(userId).then((choice) => choice ? loadStudentCourses(userId, choice) : []),
      supabase.from('tasks').select('id,title,subject,deadline,status').eq('user_id', userId).neq('status', 'completed')
        .order('deadline', { ascending: true }).limit(200).then(({ data, error }) => { if (error) throw error; return (data ?? []) as OpenTask[]; }),
    ]);
    if (version !== request.current) return;
    setCourses(courseResult.status === 'fulfilled' ? { state: 'ready', value: courseResult.value } : { state: 'error' });
    setTasks(taskResult.status === 'fulfilled' ? { state: 'ready', value: taskResult.value } : { state: 'error' });
  }, [userId]);

  const loadRecords = useCallback(async () => {
    if (!userId) return;
    const version = request.current;
    const [rows, blocks] = await Promise.allSettled([loadFocusRecords(userId, insightsFetchSince(new Date())), loadFocusBlocks(userId)]);
    if (version !== request.current) return;
    setRecords(rows.status === 'fulfilled'
      ? { state: 'ready', value: mergeFocusRecords(rows.value, blocks.status === 'fulfilled' ? blocks.value.map(recordFromBlock) : []) } : { state: 'error' });
  }, [userId]);

  useFocusEffect(useCallback(() => {
    void loadLinks().then(loadRecords);
    if (!userId) return () => { ++request.current; };
    void syncFocusRounds(userId);
    // When a sync saves a round (for example right after one is kept), the progress card refreshes quietly.
    const unsubscribe = onFocusSyncChange(userId, () => { void loadRecords(); });
    return () => { ++request.current; unsubscribe(); };
  }, [loadLinks, loadRecords, userId]));

  // The pill notice leaves by itself after a few seconds (2026-12-06, owner request); ✕ still closes it at once.
  const notice = snapshot?.state.notice ?? null;
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => dispatch({ type: 'dismissNotice', notice }), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice, dispatch]);

  if (!snapshot) {
    return <Screen compact><TaskPageHeader titleKey="focus.title" />
      <View style={[styles.card, styles.center, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
        <ActivityIndicator color={tokens.brandCyan} /><Text style={[styles.muted, { color: tokens.cardMutedText }]}>{t('focus.loading')}</Text>
      </View>
    </Screen>;
  }

  const { state, at } = snapshot;
  const active = hasActiveBlock(state);
  const onBreak = state.phase !== 'focus';
  const locked = state.status !== 'idle';
  const dialSize = Math.max(200, Math.min(260, width - spacing.space6 * 2 - spacing.space5 * 2));
  const breakKind = nextBreak(state);
  const breakMinutes = phaseLengthMs(state.settings, breakKind) / 60_000;
  const courseList = courses.state === 'ready' ? courses.value : [];
  const taskList = tasks.state === 'ready' ? tasks.value : [];
  const subjectTasks = state.link.subjectLabel && !allTasks ? taskList.filter((task) => task.subject === state.link.subjectLabel) : taskList;

  function endSession() {
    if (!active) { dispatch({ type: 'end' }); return; }
    const focus = elapsedMs(state, Date.now());
    setConfirm({ kind: 'end', keptMinutes: focus >= MIN_PARTIAL_FOCUS_MS ? Math.floor(focus / 60_000) : null });
    setConfirmOpen(true);
  }

  function chooseSubject(key: string) {
    const course = courseList.find((item) => item.id === key);
    const subjectLabel = course ? taskSubject(course) : null;
    // A linked task stays only when it belongs to the new subject.
    const keepTask = state.link.taskId && subjectLabel !== null && taskList.find((task) => task.id === state.link.taskId)?.subject === subjectLabel;
    dispatch({ type: 'link', link: { ...(keepTask ? state.link : GENERAL_STUDY), courseId: course?.id ?? null, subjectLabel } });
    setAllTasks(false);
    setPicker(null);
  }

  function chooseTask(key: string) {
    const task = taskList.find((item) => item.id === key);
    if (!task) dispatch({ type: 'link', link: { ...state.link, taskId: null, taskTitle: null } });
    else {
      // The task's own subject becomes the session subject, linked to the semester subject when one matches.
      const course = courseList.find((item) => taskSubject(item) === task.subject);
      dispatch({ type: 'link', link: { courseId: course?.id ?? null, subjectLabel: task.subject, taskId: task.id, taskTitle: task.title } });
    }
    setPicker(null);
  }

  const primary = state.status === 'running' ? { label: t('focus.pause'), icon: 'pause' as const, action: () => dispatch({ type: 'pause' }) }
    : state.status === 'paused' ? { label: t('focus.resume'), icon: 'play' as const, action: () => dispatch({ type: 'resume' }) }
      : { label: state.completedRounds ? t('focus.startNext', { round: state.completedRounds + 1 }) : t('focus.start'), icon: 'play' as const, action: () => dispatch({ type: 'start' }) };
  const secondary: { key: string; label: string; icon: 'refresh' | 'play-skip-forward' | 'stop'; onPress: () => void }[] = [
    ...(active ? [{ key: 'reset', label: t('focus.reset'), icon: 'refresh' as const, onPress: () => { setConfirm({ kind: 'reset' }); setConfirmOpen(true); } }] : []),
    ...(onBreak ? [{ key: 'skip', label: t('focus.skipBreak'), icon: 'play-skip-forward' as const, onPress: () => dispatch({ type: 'skipBreak' }) }] : []),
    ...(active || onBreak || state.completedRounds > 0 ? [{ key: 'end', label: t('focus.end'), icon: 'stop' as const, onPress: endSession }] : []),
  ];
  const syncNote = syncLine(sync);
  const showReflection = !!lastCompleted && (reflected?.id !== lastCompleted || reflected.answered);
  function answerReflection(value: FocusReflection) {
    if (!userId || !lastCompleted) return;
    setReflected({ id: lastCompleted, answered: true });
    void saveFocusReflection(userId, lastCompleted, value);
  }
  const alertNote = locked && alertResult !== 'ok'
    ? t(alertResult === 'unsupported' ? 'focus.alertsWeb' : alertResult === 'permissionDenied' ? 'focus.alertsDenied' : 'focus.alertsError') : null;

  const subjectOptions: FocusPickerOption[] = [{ key: GENERAL, label: t('focus.generalStudy') }, ...courseList.map((course) => ({ key: course.id, label: taskSubject(course) }))];
  const taskOptions: FocusPickerOption[] = [{ key: NO_TASK, label: t('focus.noTask') },
    ...subjectTasks.map((task) => ({ key: task.id, label: task.title, detail: allTasks || !state.link.subjectLabel ? task.subject : formatTaskDeadline(task.deadline, language) }))];

  // Subject and task as chips at the top of the timer card; locked while a round or break runs.
  const linkChip = (testID: string, icon: 'book-outline' | 'checkbox-outline', label: string, value: string, onPress: () => void) =>
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} accessibilityState={{ disabled: locked }} disabled={locked} onPress={onPress}
      style={({ pressed }) => [styles.chip, (pressed || locked) && styles.dimmed]}>
      <Ionicons name={icon} size={16} color={colors.white} />
      <Text numberOfLines={1} style={styles.chipText}>{value}</Text>
      {!locked && <Ionicons name="chevron-down" size={14} color={colors.white} />}
    </Pressable>;
  const summary = records.state === 'ready' ? summarizeFocus(records.value, new Date(at)) : null;
  const progressTiles = [
    { key: 'today', label: t('focus.today'), value: summary ? duration(summary.todaySeconds) : '—' },
    { key: 'week', label: t('focus.thisWeek'), value: summary ? duration(summary.weekSeconds) : '—' },
    { key: 'rounds', label: t('focus.roundsThisWeek'), value: summary ? String(summary.weekCompleted + summary.weekPartial) : '—' },
  ];
  const progressLabel = [t('focus.progressTitle'), ...(summary ? progressTiles.map((tile) => `${tile.label} ${tile.value}`) : []), t('focus.insightsLink')].join(', ');

  return <>
    <Screen compact>
      <TaskPageHeader titleKey="focus.title" />
      <View style={styles.stack}>
        {state.notice && <View testID="focus-notice" style={[styles.notice, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
          <Ionicons name={state.notice === 'discarded' ? 'information-circle-outline' : 'checkmark-circle'} size={20} color={tokens.brandCyan} />
          <Text accessibilityRole="alert" style={[styles.noticeText, { color: tokens.cardText }]}>{t(NOTICE_TEXT[state.notice])}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t('focus.dismiss')} onPress={() => dispatch({ type: 'dismissNotice', notice: state.notice })} style={styles.dismiss}>
            <Ionicons name="close" size={18} color={tokens.cardMutedText} />
          </Pressable>
        </View>}

        {/* The timer card wears the brand gradient, as every module's lead card (2026-12-06, owner request: Midnight felt
            off-brand). What is being studied sits at its top, chosen before Start; white ring, white Start pill. */}
        <LinearGradient testID="focus-timer-card" colors={colors.brandGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.card, styles.timerCard]}>
          <OnShadeAppearance shade={colors.brandBlue}>
          <View style={styles.links}>
            {linkChip('focus-subject', 'book-outline', t('focus.subject'), state.link.subjectLabel ?? t('focus.generalStudy'), () => setPicker('subject'))}
            {linkChip('focus-task', 'checkbox-outline', t('focus.task'), state.link.taskTitle ?? t('focus.noTask'), () => setPicker('task'))}
          </View>
          <FocusDial state={state} at={at} size={dialSize} onExpire={catchUp} accent={colors.white} breakAccent={colors.white} />
          <Pressable testID="focus-primary" accessibilityRole="button" accessibilityLabel={primary.label} onPress={primary.action}
            style={({ pressed }) => [styles.primary, buttonStyle('onColor', tokens), pressed && styles.pressed]}>
            <Ionicons name={primary.icon} size={20} color={colors.brandBlue} />
            <Text style={[styles.primaryText, { color: colors.brandBlue }]}>{primary.label}</Text>
          </Pressable>
          {secondary.length > 0 && <View style={styles.secondaryRow}>
            {secondary.map((item) => <Pressable key={item.key} testID={`focus-${item.key}`} accessibilityRole="button" accessibilityLabel={item.label} onPress={item.onPress}
              style={({ pressed }) => [styles.secondary, styles.secondaryFit, { borderColor: ON_DARK.line, backgroundColor: 'transparent' }, pressed && styles.pressed]}>
              <Ionicons name={item.icon} size={18} color={colors.white} />
              <Text style={[styles.secondaryText, { color: colors.white }]} numberOfLines={2}>{item.label}</Text>
            </Pressable>)}
          </View>}
          {/* Rounds done and the next break, as one quiet line under the controls (2026-12-06; was two separate cards). */}
          <View style={[styles.stats, { borderTopColor: ON_DARK.divider }]}>
            <View testID="focus-completed" accessible style={styles.stat}>
              <Text style={[styles.statLabel, { color: ON_DARK.muted }]}>{t('focus.completedRounds')}</Text>
              <Text style={[styles.statValue, { color: colors.white }]}>{state.completedRounds}</Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: ON_DARK.divider }]} />
            <View testID="focus-next-break" accessible style={styles.stat}>
              <Text style={[styles.statLabel, { color: ON_DARK.muted }]}>{t('focus.nextBreak')}</Text>
              <Text style={[styles.statSmall, { color: colors.white }]}>{onBreak ? '—' : t(breakKind === 'longBreak' ? 'focus.nextBreakLong' : 'focus.nextBreakShort', { count: breakMinutes })}</Text>
            </View>
          </View>
          {saveFailed && <Text style={[styles.note, { color: ON_DARK.error }]} accessibilityRole="alert">{t('focus.saveFailed')}</Text>}
          {alertNote && <Text testID="focus-alert-note" style={[styles.note, { color: ON_DARK.muted }]}>{alertNote}</Text>}
          </OnShadeAppearance>
        </LinearGradient>

        {showReflection && <FocusReflectionCard answered={reflected?.id === lastCompleted && reflected.answered} onAnswer={answerReflection}
          onSkip={() => { if (lastCompleted) setReflected({ id: lastCompleted, answered: false }); }} />}

        {/* Progress before settings (2026-12-06): how much was focused today and this week, a way into Focus insights. */}
        <Pressable testID="focus-insights-link" accessibilityRole="button" accessibilityLabel={progressLabel} accessibilityHint={t('focus.insightsLinkHint')}
          onPress={() => router.push('/focus-insights')} style={({ pressed }) => [styles.card, styles.progress, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }, pressed && styles.pressed]}>
          <View style={styles.progressHead}>
            <Text style={[styles.progressTitle, { color: tokens.cardText }]}>{t('focus.progressTitle')}</Text>
            <Text style={[styles.progressMore, { color: tokens.pageAccent }]}>{t('focus.progressMore')}</Text>
            <Ionicons name="chevron-forward" size={16} color={tokens.pageAccent} />
          </View>
          {records.state === 'error' ? <Text style={[styles.note, { color: tokens.cardMutedText }]}>{t('focus.insightsError')}</Text>
            : <View style={styles.tiles}>
              {progressTiles.map((tile) => <View key={tile.key} testID={`focus-progress-${tile.key}`} style={[styles.tile, { backgroundColor: tokens.cardElevated }]}>
                <Text numberOfLines={1} style={[styles.tileValue, { color: tokens.cardText }]}>{tile.value}</Text>
                <Text numberOfLines={2} style={[styles.tileLabel, { color: tokens.cardMutedText }]}>{tile.label}</Text>
              </View>)}
            </View>}
        </Pressable>

        <FocusSetup settings={state.settings} locked={locked} onSettings={(settings) => dispatch({ type: 'settings', settings })} />

        {syncNote && <View testID="focus-sync" style={styles.sync}>
          <Ionicons name={syncNote.icon} size={16} color={tokens.mutedText} />
          <Text style={[styles.syncText, { color: tokens.mutedText }]}>{t(syncNote.key, syncNote.count === undefined ? undefined : { count: syncNote.count })}</Text>
        </View>}

      </View>
    </Screen>

    <FocusPickerSheet testID="focus-subject-sheet" visible={picker === 'subject'} title={t('focus.chooseSubject')} options={subjectOptions}
      selectedKey={state.link.courseId ?? (state.link.subjectLabel ? '' : GENERAL)} state={courses.state} errorText={t('focus.subjectsError')}
      emptyText={courses.state === 'ready' && !courseList.length ? t('focus.noSubjectsNote') : undefined}
      onSelect={chooseSubject} onRetry={() => { void loadLinks(); }} onClose={() => setPicker(null)} />
    <FocusPickerSheet testID="focus-task-sheet" visible={picker === 'task'} title={t('focus.chooseTask')} options={taskOptions}
      selectedKey={state.link.taskId ?? NO_TASK} state={tasks.state} errorText={t('focus.tasksError')}
      emptyText={tasks.state === 'ready' && !subjectTasks.length ? t(state.link.subjectLabel && !allTasks ? 'focus.noTasksForSubject' : 'focus.noOpenTasks') : undefined}
      footer={state.link.subjectLabel && tasks.state === 'ready' && taskList.length > 0 ? <Pressable testID="focus-task-scope" accessibilityRole="button" onPress={() => setAllTasks((value) => !value)} style={styles.scope}>
        <Text style={[styles.scopeText, { color: tokens.brandCyan }]}>{t(allTasks ? 'focus.showSubjectTasks' : 'focus.showAllTasks')}</Text>
      </Pressable> : undefined}
      onSelect={chooseTask} onRetry={() => { void loadLinks(); }} onClose={() => setPicker(null)} />

    <ConfirmDialog testID="focus-confirm" visible={confirmOpen} busy={false} destructive={confirm.kind === 'reset'}
      title={t(confirm.kind === 'reset' ? 'focus.resetTitle' : 'focus.endTitle')}
      body={confirm.kind === 'end' ? (confirm.keptMinutes === null ? t('focus.endBodyShort') : confirm.keptMinutes === 1 ? t('focus.endBodyKeepOne') : t('focus.endBodyKeepMany', { count: confirm.keptMinutes })) : t('focus.resetBody')}
      confirmLabel={t(confirm.kind === 'reset' ? 'focus.resetConfirm' : 'focus.end')} cancelLabel={t('focus.keepGoing')}
      onCancel={() => setConfirmOpen(false)}
      onConfirm={() => { if (confirmOpen) dispatch({ type: confirm.kind }); setConfirmOpen(false); }} />
  </>;
}

// Text and lines on the gradient timer card (the Home deck's on-shade values).
const ON_DARK = { muted: 'rgba(255,255,255,0.78)', line: 'rgba(255,255,255,0.45)', divider: 'rgba(255,255,255,0.18)', error: '#FFD5D0' } as const;

const styles = StyleSheet.create({
  stack: { gap: spacing.space3 },
  card: { borderWidth: 1, borderColor: 'transparent', borderRadius: radius.radiusLg, padding: spacing.space5, gap: spacing.space4, overflow: 'hidden' },
  center: { alignItems: 'center' }, muted: { ...typography.body },
  timerCard: { alignItems: 'stretch' },
  // A pill notice, as Finance's notices (2026-12-06).
  notice: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2, borderWidth: 1, borderRadius: radius.radiusFull, paddingLeft: spacing.space4, minHeight: 48 },
  noticeText: { ...typography.label, fontWeight: '600', flex: 1, lineHeight: 18, paddingVertical: spacing.space2 },
  dismiss: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  primary: { minHeight: 54, borderRadius: radius.radiusMd, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.space2, paddingHorizontal: spacing.space5 },
  primaryText: { ...typography.body, fontWeight: '700', color: colors.white },
  pressed: { opacity: 0.75 },
  secondaryRow: { flexDirection: 'row', gap: spacing.space2 },
  secondary: { flex: 1, minHeight: 48, borderWidth: 1, borderRadius: radius.radiusMd, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.space1, paddingHorizontal: spacing.space2 },
  secondaryText: { ...typography.label, flexShrink: 1, textAlign: 'center' },
  // Three pills share one row, so they keep a smaller side padding than a full-width button.
  secondaryFit: { paddingHorizontal: spacing.space3, gap: spacing.space1 },
  note: { ...typography.label, fontWeight: '400', lineHeight: 18 },
  stats: { flexDirection: 'row', alignItems: 'center', gap: spacing.space3, borderTopWidth: 1, paddingTop: spacing.space3 },
  stat: { flex: 1, gap: 2, alignItems: 'center' }, statDivider: { width: 1, alignSelf: 'stretch' },
  statLabel: { ...typography.label }, statValue: { ...typography.body, fontWeight: '600', fontVariant: ['tabular-nums'] }, statSmall: { ...typography.body, fontWeight: '600' },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.space2, justifyContent: 'center' },
  chip: { minHeight: 44, maxWidth: '100%', flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.space3, borderRadius: radius.radiusFull,
    backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
  chipText: { ...typography.label, fontWeight: '600', color: colors.white, flexShrink: 1 },
  dimmed: { opacity: 0.6 },
  progress: { padding: spacing.space4, gap: spacing.space3 },
  progressHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.space1 },
  progressTitle: { ...typography.sectionTitle, flex: 1 }, progressMore: { ...typography.label, fontWeight: '600' },
  tiles: { flexDirection: 'row', gap: spacing.space2 },
  tile: { flex: 1, borderRadius: radius.radiusMd, paddingVertical: spacing.space3, paddingHorizontal: spacing.space2, gap: 2, alignItems: 'center' },
  tileValue: { ...typography.body, fontWeight: '700', fontVariant: ['tabular-nums'] }, tileLabel: { ...typography.label, fontWeight: '400', textAlign: 'center' },
  sync: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2, paddingHorizontal: spacing.space1 },
  syncText: { ...typography.label, fontWeight: '400', lineHeight: 18, flex: 1 },
  scope: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }, scopeText: { ...typography.body, fontWeight: '600' },
});
