import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { buttonColors, buttonStyle } from '@/components/AppButton';
import { Text } from '@/components/AppText';

import { STANDARD_DECK_CARD_HEIGHT } from '@/components/home/InsightDeck';
import { dueText } from '@/components/planner/dueText';
import { SubjectDueLine } from '@/components/planner/SubjectDueLine';
import { dayKey } from '@/components/timetable/ClassFields';
import type { TranslationKey } from '@/constants/i18n';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { focusDuration, goalProgress } from '@/lib/focusInsights';
import type { FocusGoal, FocusSummary } from '@/lib/focusInsights';
import type { WeekTasks } from '@/lib/studiesOverview';
import { minutesUntilClass, todaySchedule } from '@/lib/studiesOverview';
import type { TaskRecord } from '@/lib/tasks';
import { nextClass, shortTime, toMinutes } from '@/lib/timetable';
import type { TimetableEntry } from '@/lib/timetable';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

type IconName = ComponentProps<typeof Ionicons>['name'];
export type Loadable<T> = { state: 'loading' } | { state: 'error' } | { state: 'ready'; value: T };

/**
 * The Studies deck's cards (2026-12-06 revamp, owner-approved): Tasks on the brand gradient (the next task first, then
 * what is urgent and this week's progress), Today on a blue shade (today's classes as a short timeline), and Study time
 * on a blue shade (this week's Unifyd Focus time). Every figure comes from saved tasks, timetable classes and Focus
 * rounds; empty states stay calm and offer the existing screen. Each card fills the standard deck height.
 */

// On the brand gradient everything is white, as on Wallet's overview card.
const onBlue = { text: colors.white, muted: 'rgba(255,255,255,0.85)', tile: 'rgba(255,255,255,0.16)', track: 'rgba(255,255,255,0.3)', overdue: '#FFD5D0', today: '#FFE08A' };
const MAX_CLASSES = 4;

function Eyebrow({ icon, children, right, color }: { icon: IconName; children: string; right?: string; color?: string }) {
  const { tokens } = useAppearance();
  const tone = color ?? tokens.cardText;
  return <View style={styles.eyebrowRow}>
    <Ionicons name={icon} size={16} color={tone} />
    <Text style={[styles.eyebrow, styles.flex, { color: tone }]}>{children}</Text>
    {right ? <Text style={[styles.small, { color: color ? onBlue.muted : tokens.cardMutedText }]}>{right}</Text> : null}
  </View>;
}

function CardAction({ label, onPress, testID }: { label: string; onPress: () => void; testID: string }) {
  const { tokens } = useAppearance();
  const c = buttonColors('secondary', tokens);
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({ pressed }) => [buttonStyle('secondary', tokens), styles.action, pressed && styles.pressed]}>
    <Text style={[styles.actionText, { color: c.text }]}>{label}</Text>
    <Ionicons name="chevron-forward" size={16} color={c.text} />
  </Pressable>;
}

function Status({ children, color }: { children: string; color?: string }) {
  const { tokens } = useAppearance();
  return <View style={styles.status}><ActivityIndicator color={color ?? tokens.cardText} /><Text style={[styles.body, { color: color ?? tokens.cardMutedText }]}>{children}</Text></View>;
}

const durationText = (seconds: number, t: (key: TranslationKey, values?: Record<string, string | number>) => string) => {
  const { hours, minutes } = focusDuration(seconds);
  return hours ? t('focus.durationHM', { hours, minutes }) : t('focus.durationM', { minutes });
};

/** Card 1, on the brand gradient: the next task to handle, the urgent counts, and this week's tasks done. */
export function TasksDeckCard({ load, now, onOpenTask, hint }: {
  load: Loadable<{ next: TaskRecord | null; week: WeekTasks; total: number }>; now: Date; onOpenTask: (task: TaskRecord) => void; hint?: ReactNode;
}) {
  const { language, t } = useI18n();
  if (load.state === 'loading') return <View style={styles.card}><Status color={onBlue.text}>{t('task.loading')}</Status>{hint}</View>;
  if (load.state === 'error') return <View style={styles.card}><Text style={[styles.body, { color: onBlue.text }]} accessibilityRole="alert">{t('task.loadError')}</Text>{hint}</View>;
  const { next, week, total } = load.value;
  if (!total) return <View testID="studies-focus" style={styles.card}>
    <View style={styles.block}>
      <Text style={[styles.headline, { color: onBlue.text }]}>{t('studies.focusEmpty')}</Text>
      <Text style={[styles.body, { color: onBlue.muted }]}>{t('studies.noTasksYet')}</Text>
    </View>
    {hint}
  </View>;
  const stats: { key: string; icon: IconName; filled: IconName; label: string; value: number }[] = [
    { key: 'overdue', icon: 'alert-circle-outline', filled: 'alert-circle', label: t('task.overdue'), value: week.overdue },
    { key: 'today', icon: 'today-outline', filled: 'today', label: t('studies.dueToday'), value: week.dueToday },
    { key: 'upcoming', icon: 'calendar-outline', filled: 'calendar', label: t('studies.nextSevenDays'), value: week.nextSevenDays },
  ];
  const due = next ? dueText(next, now, language, t) : null;
  const dueColour = due?.urgency === 'overdue' ? onBlue.overdue : due?.urgency === 'today' ? onBlue.today : onBlue.muted;
  const progress = week.weekDue ? t('studies.weekProgress', { done: week.weekDone, total: week.weekDue }) : t('studies.weekProgressNone');
  return <View testID="studies-focus" style={styles.card}>
    {/* 1. Next up: the first task in the Priority tasks order. */}
    {next && due ? <Pressable testID="studies-next-task" accessibilityRole="button" accessibilityLabel={`${t('studies.nextUp')}: ${next.title}. ${[next.subject, due.text].filter(Boolean).join(', ')}`}
      onPress={() => onOpenTask(next)} style={({ pressed }) => [styles.block, pressed && styles.pressed]}>
      <Text style={[styles.small, { color: onBlue.muted }]}>{t('studies.nextUp')}</Text>
      <View style={styles.nextRow}>
        <Text numberOfLines={1} style={[styles.headline, styles.flex, { color: onBlue.text }]}>{next.title}</Text>
        <Ionicons name="chevron-forward" size={18} color={onBlue.muted} />
      </View>
      <SubjectDueLine subject={next.subject} due={due.text} style={[styles.small, { color: onBlue.muted }]} dueStyle={{ color: dueColour, fontWeight: due.urgency ? '600' : '400' }} />
    </Pressable> : <View style={styles.block}>
      <Text style={[styles.headline, { color: onBlue.text }]}>{t('studies.caughtUp')}</Text>
      <Text style={[styles.small, { color: onBlue.muted }]}>{t('studies.caughtUpBody')}</Text>
    </View>}
    {/* 2. What is urgent and what is coming; a filled icon marks a count above zero (never colour alone). */}
    <View style={styles.stats}>
      {stats.map((stat) => <View key={stat.key} testID={`studies-focus-${stat.key}`} accessible accessibilityLabel={`${stat.label}: ${stat.value}`} style={[styles.stat, { backgroundColor: onBlue.tile }]}>
        <View style={styles.statTop}>
          <Text style={[styles.statValue, { color: onBlue.text }]}>{stat.value}</Text>
          <Ionicons name={stat.value ? stat.filled : stat.icon} size={16} color={onBlue.text} />
        </View>
        <Text style={[styles.statLabel, { color: onBlue.muted }]} numberOfLines={1}>{stat.label}</Text>
      </View>)}
    </View>
    {/* 3. This week's tasks done; the bar only repeats the sentence. */}
    <View style={styles.progress}>
      <Text testID="studies-progress" style={[styles.small, { color: onBlue.text }]}>{progress}</Text>
      {week.weekDue > 0 && <View style={[styles.track, { backgroundColor: onBlue.track }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={[styles.bar, { width: `${(week.weekDone / week.weekDue) * 100}%`, backgroundColor: onBlue.text }]} />
      </View>}
    </View>
    {hint}
  </View>;
}

/** Card 2, on a blue shade: today's classes as a short timeline; after the last one, the next class on another day. */
export function TodayDeckCard({ classes, now, onOpenTimetable }: { classes: Loadable<TimetableEntry[] | null>; now: Date; onOpenTimetable: () => void }) {
  const { tokens } = useAppearance();
  const { language, t } = useI18n();
  const today = new Intl.DateTimeFormat(language === 'ms' ? 'ms-MY' : 'en-MY', { weekday: 'short', day: 'numeric', month: 'short' }).format(now);
  const eyebrow = (right?: string) => <Eyebrow icon="time-outline" right={right}>{`${t('studies.todayEyebrow')} · ${today}`}</Eyebrow>;
  if (classes.state === 'loading') return <View style={styles.card}>{eyebrow()}<Status>{t('studies.classesLoading')}</Status></View>;
  const entries = classes.state === 'ready' && classes.value ? classes.value : [];
  // No semester chosen, no classes, or a failed load: a calm note and the timetable, never an error or a setup demand.
  if (!entries.length) return <View testID="planner-next-class" style={styles.card}>
    {eyebrow()}
    <View style={styles.block}>
      <Text style={[styles.headline, { color: tokens.cardText }]}>{t('timetable.noUpcoming')}</Text>
      <Text style={[styles.body, { color: tokens.cardMutedText }]}>{t('studies.noClassBody')}</Text>
    </View>
    <CardAction testID="studies-open-timetable" label={t('studies.viewTimetable')} onPress={onOpenTimetable} />
  </View>;
  const schedule = todaySchedule(entries, now);
  const remaining = schedule.filter((item) => item.state !== 'done');
  const count = schedule.length === 1 ? t('studies.classesOne') : t('studies.classesMany', { count: schedule.length });
  const name = (entry: TimetableEntry) => entry.course_code ? `${entry.course_code} · ${entry.course_name}` : entry.course_name;

  if (!remaining.length) {
    // Nothing left today: say so, then the next class on another day (the old card's layout).
    const next = nextClass(entries, now);
    const when = next ? (() => {
      const time = `${shortTime(next.entry.start_time)}–${shortTime(next.entry.end_time)}`;
      const day = t(dayKey(next.entry.day_of_week));
      return next.daysAhead === 1 ? t('timetable.nextTomorrow', { time }) : next.daysAhead === 7 ? t('timetable.nextWeek', { day, time }) : t('timetable.nextDay', { day, time });
    })() : null;
    return <View testID="planner-next-class" style={styles.card}>
      {eyebrow(schedule.length ? count : undefined)}
      <Text style={[styles.body, { color: tokens.cardMutedText }]}>{schedule.length ? t('studies.noMoreToday') : t('studies.noClassesToday')}</Text>
      {next && when ? <View accessible accessibilityLabel={[`${t('timetable.nextClass')}: ${name(next.entry)}`, when, next.entry.location].filter(Boolean).join(', ')}
        style={[styles.nextClass, { backgroundColor: tokens.cardElevated }]}>
        <Text style={[styles.small, { color: tokens.cardMutedText }]}>{t('timetable.nextClass')}</Text>
        <Text numberOfLines={2} style={[styles.headline, { color: tokens.cardText }]}>{name(next.entry)}</Text>
        <View style={styles.line}><Ionicons name="calendar-outline" size={14} color={tokens.cardMutedText} /><Text style={[styles.small, { color: tokens.cardMutedText }]}>{when}</Text></View>
        {next.entry.location ? <View style={styles.line}><Ionicons name="location-outline" size={14} color={tokens.cardMutedText} /><Text numberOfLines={1} style={[styles.small, styles.flexShrink, { color: tokens.cardMutedText }]}>{next.entry.location}</Text></View> : null}
      </View> : <View />}
      <CardAction testID="studies-open-timetable" label={t('studies.viewTimetable')} onPress={onOpenTimetable} />
    </View>;
  }

  // The list starts at the first class not yet finished, so the timeline always shows what is still ahead.
  const firstOpen = schedule.findIndex((item) => item.state !== 'done');
  const start = Math.max(0, Math.min(firstOpen - 1, schedule.length - MAX_CLASSES));
  const shown = schedule.slice(start, start + MAX_CLASSES);
  const more = schedule.length - start - shown.length;
  return <View testID="planner-next-class" style={styles.card}>
    {eyebrow(count)}
    <View style={styles.timeline}>
      {shown.map(({ entry, state }) => {
        const highlight = state === 'now' || state === 'next';
        const begin = toMinutes(entry.start_time);
        const left = state === 'next' && begin !== null ? minutesUntilClass(begin, 0, now) : null;
        const badge = state === 'now' ? t('studies.classNow') : left === null ? null : left < 60 ? t('studies.startsInMinutes', { count: left })
          : left % 60 === 0 ? t('studies.startsInHoursExact', { hours: Math.floor(left / 60) }) : t('studies.startsInHours', { hours: Math.floor(left / 60), minutes: left % 60 });
        const label = [name(entry), `${shortTime(entry.start_time)}–${shortTime(entry.end_time)}`, entry.location, state === 'done' ? t('studies.classDone') : badge].filter(Boolean).join(', ');
        return <View key={entry.id} testID={`studies-class-${entry.id}`} accessible accessibilityLabel={label}
          style={[styles.classRow, highlight && { backgroundColor: tokens.cardElevated }, state === 'done' && styles.done]}>
          <Text style={[styles.classTime, { color: tokens.cardText }]}>{shortTime(entry.start_time)}</Text>
          <View style={styles.classBody}>
            <Text numberOfLines={1} style={[styles.className, { color: tokens.cardText }]}>{name(entry)}</Text>
            {entry.location ? <Text numberOfLines={1} style={[styles.small, { color: tokens.cardMutedText }]}>{entry.location}</Text> : null}
          </View>
          {badge ? <Text style={[styles.badge, { color: tokens.cardText }]}>{badge}</Text>
            : state === 'done' ? <Ionicons name="checkmark" size={16} color={tokens.cardMutedText} /> : null}
        </View>;
      })}
      {more > 0 && <Text style={[styles.small, styles.more, { color: tokens.cardMutedText }]}>{more === 1 ? t('studies.moreClassesOne') : t('studies.moreClassesMany', { count: more })}</Text>}
    </View>
  </View>;
}

/** Card 3, on a blue shade: this week's Unifyd Focus time, the seven days, the goal if set, and the top subjects. */
export function StudyTimeDeckCard({ load, onOpenFocus, onOpenInsights }: {
  load: Loadable<{ summary: FocusSummary; subjects: { label: string | null; seconds: number }[]; goal: FocusGoal | null }>; onOpenFocus: () => void; onOpenInsights: () => void;
}) {
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const eyebrow = <Eyebrow icon="timer-outline">{t('studies.studyEyebrow')}</Eyebrow>;
  if (load.state === 'loading') return <View style={styles.card}>{eyebrow}<Status>{t('focus.insightsLoading')}</Status></View>;
  if (load.state === 'error') return <View testID="studies-study" style={styles.card}>
    {eyebrow}<Text style={[styles.body, { color: tokens.cardMutedText }]}>{t('focus.insightsError')}</Text>
    <CardAction testID="studies-open-insights" label={t('focus.insightsLink')} onPress={onOpenInsights} />
  </View>;
  const { summary, subjects, goal } = load.value;
  if (summary.weekSeconds <= 0) return <View testID="studies-study" style={styles.card}>
    {eyebrow}
    <View style={styles.block}>
      <Text style={[styles.headline, { color: tokens.cardText }]}>{t('studies.studyEmpty')}</Text>
      <Text style={[styles.body, { color: tokens.cardMutedText }]}>{t('studies.studyEmptyBody')}</Text>
    </View>
    <CardAction testID="studies-start-focus" label={t('studies.startFocus')} onPress={onOpenFocus} />
  </View>;
  const total = durationText(summary.weekSeconds, t);
  const most = Math.max(...summary.week.map((day) => day.seconds), 1);
  const progress = goal ? goalProgress(goal, summary) : null;
  const goalLine = goal && progress ? t(goal.period === 'day' ? 'focus.goalProgressDay' : 'focus.goalProgressWeek',
    { done: durationText(progress.doneMinutes * 60, t), goal: durationText(progress.goalMinutes * 60, t) }) : null;
  const top = subjects.slice(0, 2);
  return <Pressable testID="studies-study" accessibilityRole="button" accessibilityLabel={`${t('studies.studyA11y', { time: total })}. ${t('focus.insightsLink')}`}
    onPress={onOpenInsights} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
    <View style={styles.eyebrowRow}>
      <Ionicons name="timer-outline" size={16} color={tokens.cardText} />
      <Text style={[styles.eyebrow, styles.flex, { color: tokens.cardText }]}>{t('studies.studyEyebrow')}</Text>
      <Ionicons name="chevron-forward" size={16} color={tokens.cardMutedText} />
    </View>
    <View style={styles.studyTop}>
      <View style={styles.block}>
        <Text style={[styles.small, { color: tokens.cardMutedText }]}>{t('focus.weekTitle')}</Text>
        <Text testID="studies-study-total" style={[styles.total, { color: tokens.cardText }]}>{total}</Text>
      </View>
      {/* Monday to Sunday; today is labelled in bold and future days are faint. */}
      <View style={styles.chart} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {summary.week.map((day, index) => <View key={day.key} style={styles.chartDay}>
          <View style={styles.chartBarBox}>
            <View style={[styles.chartBar, { height: `${Math.max(day.seconds ? 8 : 4, (day.seconds / most) * 100)}%`, backgroundColor: day.seconds ? tokens.cardText : tokens.cardElevated }]} />
          </View>
          <Text style={[styles.chartLabel, { color: day.isToday ? tokens.cardText : tokens.cardMutedText, fontWeight: day.isToday ? '700' : '400' }]}>{t(`timetable.dayShort${index + 1}` as TranslationKey).slice(0, 1)}</Text>
        </View>)}
      </View>
    </View>
    {goalLine && progress ? <View style={styles.progress}>
      <Text style={[styles.small, { color: tokens.cardText }]}>{progress.reached ? t('focus.goalReached') : goalLine}</Text>
      <View style={[styles.track, { backgroundColor: tokens.cardElevated }]}><View style={[styles.bar, { width: `${progress.ratio * 100}%`, backgroundColor: tokens.cardText }]} /></View>
    </View> : null}
    {top.length ? <View style={styles.subjects}>
      {top.map((subject) => <View key={subject.label ?? ''} style={styles.subjectRow}>
        <View style={[styles.dot, { backgroundColor: tokens.cardText }]} />
        <Text numberOfLines={1} style={[styles.small, styles.flex, { color: tokens.cardText }]}>{subject.label ?? t('focus.generalStudy')}</Text>
        <Text style={[styles.small, { color: tokens.cardMutedText }]}>{durationText(subject.seconds, t)}</Text>
      </View>)}
    </View> : <View />}
  </Pressable>;
}

const styles = StyleSheet.create({
  // Every card fills the deck's standard height and spreads its parts, so no empty band sits at the foot.
  card: { padding: spacing.space4, gap: spacing.space3, minHeight: STANDARD_DECK_CARD_HEIGHT, justifyContent: 'space-between' },
  block: { gap: 2 },
  flex: { flex: 1 }, flexShrink: { flexShrink: 1 },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2 },
  eyebrow: { ...typography.label, fontWeight: '700', letterSpacing: 1.2 },
  headline: { ...typography.sectionTitle, lineHeight: 25 },
  body: { ...typography.body, lineHeight: 22, flexShrink: 1 },
  small: { ...typography.label, lineHeight: 18 },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2 },
  status: { flex: 1, minHeight: 96, justifyContent: 'center', alignItems: 'flex-start', gap: spacing.space2 },
  action: { alignSelf: 'flex-start', minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.space1, paddingHorizontal: spacing.space4 },
  actionText: { ...typography.label, fontWeight: '600' }, pressed: { opacity: 0.8 },
  nextRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2 },
  stats: { flexDirection: 'row', gap: spacing.space2 },
  stat: { flex: 1, minWidth: 0, borderRadius: radius.radiusMd, paddingHorizontal: spacing.space3, paddingVertical: spacing.space2, gap: 2 },
  statTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  statValue: { fontSize: 20, fontWeight: '700', lineHeight: 26 }, statLabel: { fontSize: 12, lineHeight: 16 },
  progress: { gap: spacing.space2 },
  track: { height: 6, borderRadius: radius.radiusFull, overflow: 'hidden' }, bar: { height: 6, borderRadius: radius.radiusFull },
  timeline: { flexGrow: 1, gap: spacing.space1, justifyContent: 'flex-start' },
  classRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.space3, paddingHorizontal: spacing.space3, paddingVertical: 6, borderRadius: radius.radiusMd },
  done: { opacity: 0.55 },
  classTime: { ...typography.label, fontWeight: '700', width: 44, fontVariant: ['tabular-nums'] },
  classBody: { flex: 1, minWidth: 0 },
  className: { ...typography.label, fontWeight: '600' },
  badge: { fontSize: 12, fontWeight: '700' },
  more: { paddingLeft: spacing.space3 },
  nextClass: { borderRadius: radius.radiusMd, padding: spacing.space3, gap: 2 },
  studyTop: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: spacing.space4 },
  total: { fontSize: 28, fontWeight: '700', lineHeight: 34 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 72 },
  chartDay: { alignItems: 'center', gap: 4, height: '100%' },
  chartBarBox: { flex: 1, width: 12, justifyContent: 'flex-end' },
  chartBar: { width: 12, borderRadius: 4 },
  chartLabel: { fontSize: 11, lineHeight: 14 },
  subjects: { gap: spacing.space1 },
  subjectRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2 },
  dot: { width: 6, height: 6, borderRadius: 3 },
});
