import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import type { ComponentProps } from 'react';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/AppText';
import { PrimaryButton } from '@/components/auth/PrimaryButton';
import { FLAME } from '@/components/home/StreakStrip';
import { TaskPageHeader } from '@/components/planner/TaskPage';
import type { TranslationKey } from '@/constants/i18n';
import { colors, profileAccents, radius, spacing, typography } from '@/constants/theme';
import { useFocusEffect } from '@/hooks/useFocusEffect';
import { loadActiveDays, streakWindowStart } from '@/lib/streakData';
import { currentStreak, longestStreak, nextMilestone, shiftMonth, streakMonth } from '@/lib/streaks';
import { useAuth } from '@/providers/AuthProvider';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

type IconName = ComponentProps<typeof Ionicons>['name'];
type LoadState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; days: Set<string> };

const COUNTS: { icon: IconName; key: TranslationKey }[] = [
  { icon: 'wallet-outline', key: 'streak.countsExpense' },
  { icon: 'heart-outline', key: 'streak.countsCheckIn' },
  { icon: 'checkbox-outline', key: 'streak.countsTask' },
  { icon: 'timer-outline', key: 'streak.countsFocus' },
];

/** The streak screen (2026-12-06), opened from Home's strip: the streak, the next milestone, a month calendar, and what counts. */
export default function StreakScreen() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const { tokens } = useAppearance();
  const { language, t } = useI18n();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const [shown, setShown] = useState(() => { const now = new Date(); return { year: now.getFullYear(), month: now.getMonth() }; });
  const request = useRef(0);

  const load = useCallback(async (pull = false) => {
    const version = ++request.current;
    if (pull) setRefreshing(true); else setState({ status: 'loading' });
    try {
      if (!userId) throw new Error('No session');
      const days = await loadActiveDays(userId);
      if (version === request.current) setState({ status: 'ready', days });
    } catch {
      if (version === request.current) setState({ status: 'error' });
    } finally {
      if (version === request.current) setRefreshing(false);
    }
  }, [userId]);

  useFocusEffect(useCallback(() => {
    void load();
    return () => { ++request.current; };
  }, [load]));

  const now = new Date();
  const earliest = streakWindowStart(now);
  const canGoBack = shown.year > earliest.getFullYear() || (shown.year === earliest.getFullYear() && shown.month > earliest.getMonth());
  const canGoForward = shown.year < now.getFullYear() || (shown.year === now.getFullYear() && shown.month < now.getMonth());
  const locale = language === 'ms' ? 'ms-MY' : 'en-MY';
  const card = [styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }];

  const body = () => {
    if (state.status !== 'ready') return null;
    const streak = currentStreak(state.days, now);
    const longest = longestStreak(state.days);
    const next = nextMilestone(streak.days);
    const month = streakMonth(state.days, shown.year, shown.month, now);
    const letters = t('streak.weekdays').split(',');
    const monthName = new Date(month.year, month.month, 1).toLocaleDateString(locale, { month: 'long', year: 'numeric' });
    const dayLabel = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' });
    return <>
      <View testID="streak-hero" style={card}>
        <View style={styles.heroRow}>
          <View style={styles.heroCopy}>
            <Text testID="streak-count" style={[styles.count, { color: tokens.cardText }]}>{streak.days}</Text>
            <Text style={[styles.countLabel, { color: tokens.cardMutedText }]}>{t(streak.days === 1 ? 'streak.daysInARowOne' : 'streak.daysInARowMany')}</Text>
          </View>
          <View style={[styles.flameDisc, { backgroundColor: tokens.cardElevated }]}><Ionicons name="flame" size={44} color={FLAME} /></View>
        </View>
        <Text style={[styles.line, { color: tokens.cardText }]}>{streak.days === 0 ? t('streak.start') : streak.includesToday ? t('streak.doneToday') : t('streak.keepGoing')}</Text>
        <View style={[styles.divider, { backgroundColor: tokens.border }]} />
        <Text testID="streak-longest" style={[styles.meta, { color: tokens.cardMutedText }]}>{longest === 1 ? t('streak.longestOne') : t('streak.longestMany', { count: longest })}</Text>
        <Text testID="streak-next" style={[styles.meta, { color: tokens.cardMutedText }]}>
          {next === null ? t('streak.allMilestones') : next - streak.days === 1 ? t('streak.nextOne', { milestone: next }) : t('streak.nextMany', { count: next - streak.days, milestone: next })}
        </Text>
      </View>

      <Pressable testID="streak-rewards" accessibilityRole="button" accessibilityLabel={`${t('rewards.open')}. ${t('rewards.openHint')}`} onPress={() => router.push('/rewards')}
        style={({ pressed }) => [card, styles.rewards, pressed && styles.pressed]}>
        <View style={[styles.rewardIcon, { backgroundColor: `${profileAccents.programme}1A` }]}><Ionicons name="gift-outline" size={20} color={profileAccents.programme} /></View>
        <View style={styles.heroCopy}>
          <Text style={[styles.line, { color: tokens.cardText }]}>{t('rewards.open')}</Text>
          <Text style={[styles.meta, { color: tokens.cardMutedText }]}>{t('rewards.openHint')}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={tokens.cardMutedText} />
      </Pressable>

      <View testID="streak-calendar" style={card}>
        <View style={styles.monthRow}>
          <Text style={[styles.monthName, { color: tokens.cardText }]} accessibilityRole="header">{monthName}</Text>
          <Pressable testID="streak-prev" accessibilityRole="button" accessibilityLabel={t('streak.prevMonth')} disabled={!canGoBack} accessibilityState={{ disabled: !canGoBack }}
            onPress={() => setShown(shiftMonth(shown.year, shown.month, -1))} style={[styles.arrow, !canGoBack && styles.disabled]}>
            <Ionicons name="chevron-back" size={22} color={tokens.cardText} />
          </Pressable>
          <Pressable testID="streak-next-month" accessibilityRole="button" accessibilityLabel={t('streak.nextMonth')} disabled={!canGoForward} accessibilityState={{ disabled: !canGoForward }}
            onPress={() => setShown(shiftMonth(shown.year, shown.month, 1))} style={[styles.arrow, !canGoForward && styles.disabled]}>
            <Ionicons name="chevron-forward" size={22} color={tokens.cardText} />
          </Pressable>
        </View>
        <View style={[styles.stat, { backgroundColor: tokens.cardElevated }]}>
          <Ionicons name="flame" size={18} color={FLAME} />
          <Text testID="streak-month-count" style={[styles.statText, { color: tokens.cardText }]}>{t('streak.monthActive', { count: month.activeCount })}</Text>
        </View>
        <View style={styles.grid} importantForAccessibility="no">
          {letters.map((letter, index) => <Text key={`h${index}`} style={[styles.cell, styles.weekday, { color: tokens.cardMutedText }]}>{letter}</Text>)}
          {Array.from({ length: month.leadingBlanks }, (_, index) => <View key={`b${index}`} style={styles.cell} />)}
          {month.days.map((day) => (
            <View key={day.date} testID={day.active ? 'streak-day-active' : undefined} style={styles.cell}
              accessible accessibilityLabel={t(day.active ? 'streak.dayActive' : 'streak.dayEmpty', { date: dayLabel(day.date) })}>
              <View style={[styles.dayCircle, day.active && { backgroundColor: colors.brandBlue }, day.isToday && !day.active && { borderWidth: 2, borderColor: tokens.pageAccent }]}>
                <Text style={[styles.dayNumber, { color: day.active ? colors.white : day.future ? tokens.subtleText : tokens.cardText }, day.isToday && styles.today]}>{day.dayOfMonth}</Text>
              </View>
            </View>
          ))}
        </View>
      </View>

      <View testID="streak-counts" style={card}>
        <Text style={[styles.sectionTitle, { color: tokens.cardText }]} accessibilityRole="header">{t('streak.whatCounts')}</Text>
        {COUNTS.map((item) => (
          <View key={item.key} style={styles.countRow}>
            <View style={[styles.countIcon, { backgroundColor: tokens.cardElevated }]}><Ionicons name={item.icon} size={18} color={tokens.brandCyan} /></View>
            <Text style={[styles.countText, { color: tokens.cardText }]}>{t(item.key)}</Text>
          </View>
        ))}
        <Text style={[styles.meta, { color: tokens.cardMutedText }]}>{t('streak.countsNote')}</Text>
      </View>
    </>;
  };

  return <ScrollView style={{ backgroundColor: tokens.screenBackground }}
    contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.space4, paddingBottom: insets.bottom + spacing.space8 }]}
    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { void load(true); }} tintColor={tokens.brandCyan} colors={[tokens.brandBlue]} />}>
    <TaskPageHeader titleKey="streak.title" />
    {state.status === 'loading' && <View style={card}><ActivityIndicator color={tokens.brandCyan} /><Text style={[styles.muted, { color: tokens.cardMutedText }]}>{t('streak.loading')}</Text></View>}
    {state.status === 'error' && <View style={card}>
      <Text style={[styles.muted, { color: tokens.cardText }]} accessibilityRole="alert">{t('streak.loadError')}</Text>
      <PrimaryButton onPress={() => { void load(); }}>{t('streak.retry')}</PrimaryButton>
    </View>}
    {body()}
  </ScrollView>;
}

const CELL = `${100 / 7}%` as const;

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 568, alignSelf: 'center', paddingHorizontal: spacing.space6, gap: spacing.space4 },
  card: { borderRadius: radius.radiusLg, borderWidth: 1, padding: spacing.space5, gap: spacing.space3 },
  muted: { ...typography.body, lineHeight: 22 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space4 },
  heroCopy: { flex: 1 },
  count: { ...typography.display, fontSize: 48, lineHeight: 54 },
  countLabel: { ...typography.body },
  flameDisc: { width: 72, height: 72, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center' },
  line: { ...typography.body, fontWeight: '600' },
  divider: { height: 1 },
  meta: { ...typography.label, lineHeight: 18 },
  rewards: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.space4 },
  rewardIcon: { width: 40, height: 40, borderRadius: radius.radiusSm, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.75 },
  monthRow: { flexDirection: 'row', alignItems: 'center' },
  monthName: { ...typography.sectionTitle, flex: 1 },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.3 },
  stat: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2, alignSelf: 'flex-start', borderRadius: radius.radiusFull, paddingHorizontal: spacing.space3, paddingVertical: spacing.space1 },
  statText: { ...typography.label, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.space1 },
  cell: { width: CELL, alignItems: 'center', justifyContent: 'center', minHeight: 40 },
  weekday: { ...typography.label, fontSize: 12, fontWeight: '600', textAlign: 'center', minHeight: 24 },
  dayCircle: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  dayNumber: { ...typography.label, fontWeight: '600' },
  today: { fontWeight: '800' },
  sectionTitle: { ...typography.sectionTitle },
  countRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space3 },
  countIcon: { width: 36, height: 36, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center' },
  countText: { ...typography.body },
});
