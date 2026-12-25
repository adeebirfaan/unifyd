import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { buttonColors, buttonStyle } from '@/components/AppButton';
import { Text } from '@/components/AppText';
import { BrandBand } from '@/components/BrandBand';

import { FinanceToast } from '@/components/finance/FinanceToast';
import type { ToastMessage } from '@/components/finance/FinanceToast';
import { IconQuickActions } from '@/components/IconQuickActions';
import { DeckSwipeHint } from '@/components/home/DeckSwipeHint';
import { InsightDeck } from '@/components/home/InsightDeck';
import { AllTasksSheet } from '@/components/planner/AllTasksSheet';
import { StudyTimeDeckCard, TasksDeckCard, TodayDeckCard } from '@/components/planner/StudiesCards';
import type { Loadable } from '@/components/planner/StudiesCards';
import { TaskRow } from '@/components/planner/TaskRow';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { useFocusEffect } from '@/hooks/useFocusEffect';
import { CARD_SHADES } from '@/lib/cardShades';
import { loadFocusRecords, readFocusGoal } from '@/lib/focusHistory';
import { mergeFocusRecords, recordFromBlock, summarizeFocus, weekStart } from '@/lib/focusInsights';
import type { FocusGoal, FocusRecord } from '@/lib/focusInsights';
import { loadFocusBlocks } from '@/lib/focusStorage';
import { readSemesterChoice } from '@/lib/semesterCourses';
import { PRIORITY_PREVIEW_LIMIT, priorityTasks, weekFocusSubjects, weekTasks } from '@/lib/studiesOverview';
import { sortTasks } from '@/lib/tasks';
import type { TaskRecord } from '@/lib/tasks';
import { supabase } from '@/lib/supabase';
import { syncTaskReminders } from '@/lib/taskReminders';
import type { TimetableEntry } from '@/lib/timetable';
import { loadTimetableEntries } from '@/lib/timetableEntries';
import { useScrollTopOnLeave } from '@/hooks/useScrollTopOnLeave';
import { useAuth } from '@/providers/AuthProvider';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';
import type { TranslationKey } from '@/constants/i18n';

type LoadState = 'loading' | 'ready' | 'error';
const PAGE_SIZE = 500;
/** A reminder that was not set: the pill's short second line, and the full sentence for screen readers. */
const REMINDER_ISSUES: Record<string, { detail: TranslationKey; label: TranslationKey }> = {
  past: { detail: 'subscription.reminderShort.past', label: 'task.reminderPast' },
  permissionDenied: { detail: 'subscription.reminderShort.permissionDenied', label: 'task.reminderPermission' },
  unsupported: { detail: 'subscription.reminderShort.unsupported', label: 'task.reminderWeb' },
  error: { detail: 'subscription.reminderShort.error', label: 'task.reminderUnavailable' },
  updateError: { detail: 'task.reminderShortUpdate', label: 'task.reminderUpdateError' },
};

/**
 * Studies main page (2026-10-13 revamp, matching Wallet; deck revamped 2026-12-06): a compact header, the Studies deck (Tasks, Today, Study time) with
 * the four icon shortcuts (Add task, My semester, My timetable, Focus mode) below it, and
 * stable direct selection (Academic focus first, on the brand gradient), then Priority tasks: at most five incomplete tasks in `priorityTasks` order, with
 * "View all (N)" opening every task in a sheet. Task loading, completing/reopening, and every route are unchanged.
 */

export default function PlannerScreen() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const { tokens } = useAppearance();
  const { language, t } = useI18n();
  const { saved, updated, deleted, statusChanged, reminderIssue } = useLocalSearchParams<{ saved?: string; updated?: string; deleted?: string; statusChanged?: string; reminderIssue?: string }>();
  const [state, setState] = useState<LoadState>('loading');
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusError, setStatusError] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const version = useRef(0);
  const scrollRef = useRef<ScrollViewInstance>(null);
  useScrollTopOnLeave(scrollRef);
  // Read on focus and refresh, so overdue, due-today, and "starts in" follow the device clock without ticking.
  const [now, setNow] = useState(() => new Date());
  // null value: no semester chosen yet (or classes unavailable), shown as a calm empty card rather than an error.
  const [classes, setClasses] = useState<Loadable<TimetableEntry[] | null>>({ state: 'loading' });
  // This week's Unifyd Focus rounds (synced and still on this device, merged by ID) and the optional goal, for Study time.
  const [focusRounds, setFocusRounds] = useState<Loadable<{ records: FocusRecord[]; goal: FocusGoal | null }>>({ state: 'loading' });
  const [allOpen, setAllOpen] = useState(false);

  const loadTasks = useCallback(async (refresh = false) => {
    const request = ++version.current;
    if (refresh) setRefreshing(true);
    // Coming back keeps the tasks on screen while they are read again, as Home does (2026-12-25).
    else setState((current) => current === 'ready' ? current : 'loading');
    if (!userId) { setState('error'); setRefreshing(false); return; }
    try {
      const loaded: TaskRecord[] = [];
      for (let offset = 0; ; offset += PAGE_SIZE) {
        const { data, error } = await supabase.from('tasks').select('*')
          .eq('user_id', userId).order('id', { ascending: true }).range(offset, offset + PAGE_SIZE - 1);
        if (request !== version.current) return;
        if (error) throw error;
        const page = (data ?? []) as TaskRecord[];
        loaded.push(...page);
        if (page.length < PAGE_SIZE) break;
      }
      setTasks(sortTasks(loaded));
      setState('ready');
    } catch {
      if (request === version.current) { setTasks([]); setState('error'); }
    } finally {
      if (request === version.current) setRefreshing(false);
    }
  }, [userId]);

  useFocusEffect(useCallback(() => {
    setNow(new Date());
    void loadTasks();
    return () => { ++version.current; };
  }, [loadTasks]));

  // Today's classes come from the semester last chosen in My semester or My timetable.
  // A failed timetable read shows the calm "no upcoming classes" card, as before.
  useFocusEffect(useCallback(() => {
    let active = true;
    if (!userId) { setClasses({ state: 'ready', value: null }); return; }
    void readSemesterChoice(userId).then(async (choice) => {
      if (!active) return;
      if (!choice) { setClasses({ state: 'ready', value: null }); return; }
      const [rows] = await Promise.allSettled([loadTimetableEntries(userId, choice)]);
      if (!active) return;
      setClasses({ state: 'ready', value: rows.status === 'fulfilled' ? rows.value : null });
    });
    return () => { active = false; };
  }, [userId]));

  // Study time: this week's synced rounds (from a day before Monday, for long rounds) plus rounds waiting on this
  // device, as Focus insights reads them. Synced rows failing shows the card's calm error; device rounds alone never do.
  useFocusEffect(useCallback(() => {
    let active = true;
    if (!userId) { setFocusRounds({ state: 'error' }); return; }
    const since = new Date(weekStart(new Date()).getTime() - 86_400_000);
    void Promise.allSettled([loadFocusRecords(userId, since), loadFocusBlocks(userId), readFocusGoal(userId)]).then(([rows, blocks, goal]) => {
      if (!active) return;
      if (rows.status !== 'fulfilled') { setFocusRounds({ state: 'error' }); return; }
      const device = blocks.status === 'fulfilled' ? blocks.value.map(recordFromBlock) : [];
      setFocusRounds({ state: 'ready', value: { records: mergeFocusRecords(rows.value, device), goal: goal.status === 'fulfilled' ? goal.value : null } });
    });
    return () => { active = false; };
  }, [userId]));

  const showToast = useCallback((text: string, issue?: string) => {
    const reminder = issue ? REMINDER_ISSUES[issue] : undefined;
    setToast({ id: Date.now(), text, ...(reminder ? { detail: t(reminder.detail), detailLabel: t(reminder.label) } : null) });
  }, [t]);
  // The result a returning screen passed in: the shared pill (leaves by itself), shown once, then the parameters are cleared.
  useFocusEffect(useCallback(() => {
    const text = saved ? t('task.saved') : updated ? t('task.updated') : deleted ? t('task.deleted') : statusChanged === 'completed' ? t('task.completedFeedback') : statusChanged === 'reopened' ? t('task.reopenedFeedback') : null;
    if (!text) return;
    showToast(text, reminderIssue);
    router.setParams({ saved: undefined, updated: undefined, deleted: undefined, statusChanged: undefined, reminderIssue: undefined });
  }, [saved, updated, deleted, statusChanged, reminderIssue, showToast, t]));

  async function toggle(task: TaskRecord) {
    if (!userId || busyId) return;
    setBusyId(task.id);
    setStatusError(false);
    const completing = task.status !== 'completed';
    try {
      const { data, error } = await supabase.from('tasks').update({ status: completing ? 'completed' : 'pending', completed_at: completing ? new Date().toISOString() : null })
        .eq('id', task.id).eq('user_id', userId).select('id').maybeSingle();
      if (error || !data) { setStatusError(true); return; }
      const result = task.reminder_offset_minutes != null
        ? await syncTaskReminders(userId, language, !completing) : 'ok';
      if (result !== 'ok' && task.reminder_offset_minutes != null && !(completing && result === 'unsupported')) showToast(t(completing ? 'task.completedFeedback' : 'task.reopenedFeedback'), completing ? 'updateError' : result);
      await loadTasks(true);
    } catch { setStatusError(true); }
    finally { setBusyId(null); }
  }

  const preview = state === 'ready' ? priorityTasks(tasks, now).slice(0, PRIORITY_PREVIEW_LIMIT) : [];
  const openTask = (task: TaskRecord) => router.push({ pathname: '/task-detail', params: { id: task.id } });
  const addTask = () => router.push('/add-task');
  const card = [styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }];
  const taskLoad: Parameters<typeof TasksDeckCard>[0]['load'] = state === 'ready'
    ? { state, value: { next: priorityTasks(tasks, now)[0] ?? null, week: weekTasks(tasks, now), total: tasks.length } } : { state };
  const studyLoad: Parameters<typeof StudyTimeDeckCard>[0]['load'] = focusRounds.state === 'ready'
    ? { state: 'ready', value: { summary: summarizeFocus(focusRounds.value.records, now), subjects: weekFocusSubjects(focusRounds.value.records, now), goal: focusRounds.value.goal } }
    : focusRounds;

  return <>
    <ScrollView ref={scrollRef} style={{ backgroundColor: tokens.screenBackground }} contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setNow(new Date()); void loadTasks(true); }} tintColor={tokens.brandCyan} colors={[tokens.brandBlue]} />}>
      {/* 1. Brand band with the page title (2026-12 colour revamp). */}
      <BrandBand poof="studies" streak><Text accessibilityRole="header" style={[styles.heading, { color: colors.white }]}>{t('tab.planner')}</Text></BrandBand>

      {statusError && <Text style={[styles.feedback, { color: tokens.errorText }]} accessibilityRole="alert">{t('task.statusError')}</Text>}

      {/* 2. Studies deck, as Wallet's Finance deck (2026-12-06 revamp): Tasks on the brand gradient, then Today and Study
          time on blue shades; sliding dots under the deck, and a hint on the first card naming the cards behind it. */}
      <InsightDeck testID="studies-deck" indicator="dots"
        dotLabel={(item, position, total) => t('studies.deckDot', { name: item.name, position: position + 1, total })}
        cards={[
          { key: 'tasks', name: t('studies.cardTasks'), tab: t('studies.tabTasks'), surface: 'hero', render: (front, goTo) => <TasksDeckCard load={taskLoad} now={now} onOpenTask={openTask}
            hint={<DeckSwipeHint testID="studies-deck-hint" play={front} label={t('studies.deckHint', { names: `${t('studies.cardToday')} · ${t('studies.cardStudy')}` })} onPress={() => goTo(1)} />} /> },
          { key: 'today', name: t('studies.cardToday'), surface: 'shade', shade: CARD_SHADES.navy, render: () => <TodayDeckCard classes={classes} now={now} onOpenTimetable={() => router.push('/timetable')} /> },
          { key: 'study', name: t('studies.cardStudy'), surface: 'shade', shade: CARD_SHADES.indigo, render: () => <StudyTimeDeckCard load={studyLoad}
            onOpenFocus={() => router.push('/focus')} onOpenInsights={() => router.push('/focus-insights')} /> },
        ]} />

      {/* 3. Four round shortcuts below the deck, as on every module. Reminder history lives in the Home notifications inbox (2026-12-06). */}
      <View testID="planner-quick-actions"><IconQuickActions testIDPrefix="planner-quick" actions={[
        { key: 'add', icon: 'add', label: t('task.add'), a11y: t('task.add'), onPress: addTask, primary: true },
        { key: 'semester', icon: 'book-outline', label: t('studies.actionSemester'), a11y: t('semester.title'), onPress: () => router.push('/my-semester') },
        { key: 'timetable', icon: 'grid-outline', label: t('studies.actionTimetable'), a11y: t('timetable.title'), onPress: () => router.push('/timetable') },
        { key: 'focus', icon: 'timer-outline', label: t('focus.actionLabel'), a11y: t('focus.actionA11y'), onPress: () => router.push('/focus') },
      ]} />
      </View>

      {/* 4. Priority tasks: incomplete only, at most five, in one grouped card. */}
      <View style={styles.sectionHeader}>
        <Text accessibilityRole="header" style={[styles.sectionTitle, { color: tokens.screenText }]}>{t('studies.priorityTitle')}</Text>
        {state === 'ready' && tasks.length > 0 && <Pressable testID="view-all-tasks" accessibilityRole="button" accessibilityLabel={t('studies.viewAllA11y', { count: tasks.length })}
          accessibilityHint={t('studies.viewAllHint')} onPress={() => setAllOpen(true)} style={({ pressed }) => [styles.viewAll, pressed && styles.pressed]}>
          <Text style={[styles.viewAllText, { color: tokens.pageAccent }]}>{t('studies.viewAll', { count: tasks.length })}</Text>
          <Ionicons name="chevron-forward" size={16} color={tokens.pageAccent} />
        </Pressable>}
      </View>
      {state === 'loading' ? <View style={card}><ActivityIndicator color={tokens.brandCyan} /><Text style={[styles.muted, { color: tokens.cardMutedText }]}>{t('task.loading')}</Text></View>
        : state === 'error' ? <View style={card}>
          <Text style={[styles.muted, { color: tokens.cardText }]} accessibilityRole="alert">{t('task.loadError')}</Text>
          <Pressable accessibilityRole="button" onPress={() => { void loadTasks(); }} style={styles.retry}><Text style={[styles.retryText, { color: tokens.brandCyan }]}>{t('task.retry')}</Text></Pressable>
        </View>
          : preview.length === 0 ? <View testID="priority-empty" style={card}>
            <Ionicons name={tasks.length ? 'checkmark-done-circle-outline' : 'calendar-outline'} size={28} color={tokens.brandCyan} />
            <Text style={[styles.cardTitle, { color: tokens.cardText }]}>{tasks.length ? t('studies.caughtUp') : t('task.emptyTitle')}</Text>
            <Text style={[styles.muted, { color: tokens.cardMutedText }]}>{tasks.length ? t('studies.caughtUpBody') : t('task.emptyBody')}</Text>
            <Pressable testID="priority-add" accessibilityRole="button" accessibilityLabel={t('studies.addFirst')} onPress={addTask}
              style={({ pressed }) => [styles.addFirst, buttonStyle('primary', tokens), styles.addFirstFit, pressed && styles.pressed]}>
              <Ionicons name="add" size={18} color={buttonColors('primary', tokens).text} /><Text style={[styles.addFirstText, { color: buttonColors('primary', tokens).text }]}>{t('studies.addFirst')}</Text>
            </Pressable>
          </View>
            : <View testID="priority-tasks">{preview.map((task, index) => <TaskRow key={task.id} task={task} now={now} first={index === 0} last={index === preview.length - 1}
              busy={busyId === task.id} disabled={!!busyId} onOpen={() => openTask(task)} onToggle={() => { void toggle(task); }} />)}</View>}
    </ScrollView>
    <AllTasksSheet visible={allOpen} tasks={tasks} state={state} now={now} refreshing={refreshing} busyId={busyId}
      onRefresh={() => { setNow(new Date()); void loadTasks(true); }} onClose={() => { setAllOpen(false); setToast(null); }} toast={toast} onToastDone={() => setToast(null)}
      // iOS refuses to present a screen over an open modal, so the sheet closes first.
      onOpenTask={(task) => { setAllOpen(false); setToast(null); openTask(task); }} onToggle={(task) => { void toggle(task); }} />
    <FinanceToast testID="studies-toast" toast={allOpen ? null : toast} onDone={() => setToast(null)} />
  </>;
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.space6, paddingBottom: 112, gap: spacing.space3, width: '100%', maxWidth: 568, alignSelf: 'center' },
  heading: { ...typography.screenTitle },
  feedback: { ...typography.label },
  card: { borderRadius: radius.radiusLg, borderWidth: 1, padding: spacing.space5, gap: spacing.space3 }, cardTitle: { ...typography.sectionTitle }, muted: { ...typography.body, lineHeight: 23 },
  // 32 pt under the icons, and always 44 pt tall (View all's height), so the spacing holds without it; Finance copies it (owner, 2026-12-22).
  sectionHeader: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.space2, marginTop: spacing.space5 },
  sectionTitle: { ...typography.sectionTitle },
  viewAll: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 2, paddingLeft: spacing.space2 },
  viewAllText: { ...typography.label, fontWeight: '700' }, pressed: { opacity: 0.7 },
  retry: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }, retryText: { ...typography.body, fontWeight: '600' },
  addFirstFit: { minHeight: 44, paddingHorizontal: spacing.space4, gap: spacing.space1 },
  addFirst: { alignSelf: 'flex-start', minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.space1, borderRadius: radius.radiusMd, paddingHorizontal: spacing.space4 },
  addFirstText: { ...typography.body, fontWeight: '700' },
});
