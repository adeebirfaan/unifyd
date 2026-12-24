import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { buttonColors, buttonStyle } from '@/components/AppButton';
import { Text } from '@/components/AppText';

import { AnimatedMoneyAmount } from '@/components/AnimatedMoneyAmount';
import { FinanceNumber } from '@/components/FinanceNumber';
import { STANDARD_DECK_CARD_HEIGHT } from '@/components/home/InsightDeck';
import { colors, radius, spacing, typography } from '@/constants/theme';
import type { BudgetPeriodType } from '@/lib/budgetPeriod';
import { formatPercentage } from '@/lib/budgetSummary';
import type { calculateBudgetSummary } from '@/lib/budgetSummary';
import { formatRinggit } from '@/lib/expenseHistory';
import { budgetStatus, usageFraction } from '@/lib/walletOverview';
import type { PeriodPace } from '@/lib/walletOverview';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

/** The bar's fill: green while spending is fine, amber from 80% of the budget, red when over (owner request 2026-12-23). */
const BAR_FILL = { healthy: '#16A34A', near: colors.warning, over: '#DC2626' } as const;

/** Room for one character of the 32 pt amount (0.6 em wide), with the fitting margin AnimatedMoneyAmount keeps. */
const AMOUNT_CHAR = 19.6;

type Summary = ReturnType<typeof calculateBudgetSummary>;

/**
 * The first thing on Finance (2026-12-22 refinement, lecturer feedback "too crowded"): the period pills, then only
 * three things: what is left (large), a bar of the budget used with a marker for today, and what was spent against the
 * budget under the bar. Since 2026-12-23 the figures carry one word each ("left", "a day") and spent is a minus amount,
 * not red: red means over budget. A "Budget RM 500.00 ›" chip opens Manage budget ("Adjust …" when over); near the
 * limit "Almost used up" shows in amber; without a budget, columns for the daily average and days left, and a full-width "Set a budget" button. The day count, daily average and pace live on the Budget page. A "swipe for more"
 * hint may sit at the foot. Every value comes from `calculateBudgetSummary` and `periodPace`; nothing is projected.
 */
export function FinanceOverviewCard({ period, summary, pace, state, memoryKey, onRetry, onSetBudget, embedded = false, play = true, past = false, periodControls, hint }: {
  period: BudgetPeriodType; summary: Summary; pace: PeriodPace; state: 'loading' | 'ready' | 'error'; memoryKey: string; onRetry: () => void; onSetBudget: () => void;
  /** Inside the Finance deck, on the Home overview's brand gradient: no own surface, white text, the deck's full height. */
  embedded?: boolean;
  /** Whether the primary amount may roll (false while the card waits behind the deck's front card). */
  play?: boolean;
  /** An earlier week or month: "this period" wording, no marker for today, and no budget action. */
  past?: boolean;
  /** The period pills, shown at the top in every state (so an error can still be left by changing the period). */
  periodControls?: ReactNode;
  /** Shown at the foot of the card (the deck's swipe hint). */
  hint?: ReactNode;
}) {
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const { width, fontScale } = useWindowDimensions();
  const status = budgetStatus(summary);
  const monthly = period === 'monthly';
  // On the blue gradient, text is white (as on the Home overview card); "near" and "over" use light amber and red that
  // keep their contrast on blue, and words always carry the meaning too. The bar's track is solid white with a navy
  // marker: green, amber and red all fade into the blue on a see-through track.
  const c = embedded ? {
    text: colors.white, muted: 'rgba(255,255,255,0.85)', accent: colors.white, track: colors.white, chip: 'rgba(255,255,255,0.16)',
    error: '#FFD5D0', warning: '#FFE08A', marker: '#0A3F94',
  } : {
    text: tokens.cardText, muted: tokens.cardMutedText, accent: tokens.brandCyan, track: tokens.cardElevated, chip: tokens.cardElevated,
    error: tokens.cardErrorText, warning: tokens.cardWarningText, marker: tokens.cardText,
  };
  const card = embedded ? styles.embedded : [styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }];

  if (state !== 'ready') {
    return <View testID="budget-summary" style={card}>
      {periodControls}
      {state === 'loading' ? <View style={styles.message}><ActivityIndicator color={c.accent} /><Text style={[styles.muted, { color: c.muted }]}>{t('budget.summaryLoading')}</Text></View>
        : <View style={styles.message}>
          <Text style={[styles.muted, { color: c.error }]} accessibilityRole="alert">{t('budget.summaryError')}</Text>
          <Pressable accessibilityRole="button" onPress={onRetry} style={styles.link}><Text style={[styles.linkText, { color: c.accent }]}>{t('wallet.retry')}</Text></Pressable>
        </View>}
      {hint}
    </View>;
  }

  const spent = formatRinggit(summary.spentCents / 100);
  const money = (testID: string, cents: number) => <FinanceNumber testID={testID} style={[styles.lineValue, { color: c.text }]}>{formatRinggit(cents / 100)}</FinanceNumber>;
  const stat = (label: string, value: ReactNode) => <View style={styles.stat}>
    <Text numberOfLines={1} style={[styles.small, { color: c.muted }]}>{label}</Text>{value}
  </View>;

  if (status === 'noBudget') {
    const spentLabel = t(past ? 'wallet.spentPast' : monthly ? 'wallet.spentMonthly' : 'wallet.spentWeekly');
    return <View testID="budget-summary" style={card}>
      {periodControls}
      <View style={styles.block}>
        <Text style={[styles.label, { color: c.muted }]}>{spentLabel}</Text>
        <AnimatedMoneyAmount testID="budget-spent" play={play} cents={summary.spentCents} memoryKey={`${memoryKey}:spent`} accessibilityLabel={`${spentLabel}, ${spent}`} style={[styles.primary, { color: c.text }]} />
      </View>
      {/* Two labelled columns: the daily average, and the days left in the current period. */}
      <View style={styles.stats}>
        {stat(t('wallet.dailyAverageShort'), money('budget-daily-average', Math.round(summary.dailyAverage * 100)))}
        {!past && stat(t('wallet.daysLeft'), <Text testID="budget-days-left" style={[styles.lineValue, { color: c.text }]}>{pace.daysLeft}</Text>)}
      </View>
      {/* The button says it all; an earlier period cannot get a budget, so it says so in words instead. */}
      {past ? <Text style={[styles.small, { color: c.muted }]}>{t('budget.noBudgetPast')}</Text>
        : <Pressable testID="budget-set" accessibilityRole="button" onPress={onSetBudget} style={({ pressed }) => [buttonStyle(embedded ? 'onColor' : 'secondary', tokens), styles.setBudget, pressed && styles.pressed]}>
          <Ionicons name="add" size={18} color={buttonColors(embedded ? 'onColor' : 'secondary', tokens).text} /><Text style={[styles.linkText, { color: buttonColors(embedded ? 'onColor' : 'secondary', tokens).text }]}>{t('wallet.setBudgetAction')}</Text>
        </Pressable>}
      {hint}
    </View>;
  }

  const over = status === 'over';
  const balance = formatRinggit(Math.abs(summary.balanceCents ?? 0) / 100);
  const budget = formatRinggit((summary.budgetCents ?? 0) / 100);
  const near = status === 'near';
  // Read aloud with the amount; on screen one word ("left", "over budget") does it, and the period is on the card's pill.
  const label = over ? t('budget.overBudget') : t(past ? 'wallet.availablePast' : monthly ? 'wallet.availableMonthly' : 'wallet.availableWeekly');
  const fraction = usageFraction(summary) ?? 0;
  const percent = formatPercentage(summary.percentageUsed ?? 0);
  const paceLabel = past ? t('wallet.usedPastA11y', { percent }) : t('wallet.paceA11y', { percent, day: pace.elapsedDays, total: pace.totalDays });

  // Small phones: the budget button drops its arrow, and the word beside a long amount gets smaller, so neither line wraps.
  const narrow = width / fontScale < 360;
  const amountWidth = Math.ceil(balance.length * AMOUNT_CHAR * fontScale);
  const smallWord = over && width - 80 - amountWidth < 120 * fontScale;
  // A few words, each beside its own figure (owner, 2026-12-23): "RM 232.30 left", "RM 25.81 a day", then the bar with what
  // was spent (a minus) under its start and the budget under its end. The full labels are still read aloud.
  return <View testID="budget-summary" style={card}>
    {periodControls}
    <View testID={over ? 'budget-overspent' : 'budget-remaining'} style={styles.block}>
      <View style={styles.amountRow}>
        {/* The amount fits its font to its own width, so the width comes from its characters, never from its drawn size (that made it shrink frame by frame). */}
        <View style={[styles.amountFit, { width: amountWidth }]}>
          <AnimatedMoneyAmount play={play} cents={Math.abs(summary.balanceCents ?? 0)} memoryKey={`${memoryKey}:${over ? 'over' : 'available'}`} accessibilityLabel={`${label}, ${balance}`} style={[styles.primary, { color: over ? c.error : c.text }]} />
        </View>
        <Text style={[styles.amountWord, smallWord && styles.amountWordSmall, { color: over ? c.error : c.text }]}>{t(over ? 'wallet.overWord' : 'wallet.leftWord')}</Text>
      </View>
      {(near || (!past && pace.perDayLeftCents !== null)) && <View style={styles.subRow}>
        {!past && pace.perDayLeftCents !== null && <View accessible accessibilityRole="text" accessibilityLabel={`${t('wallet.perDayLeft')}, ${formatRinggit(pace.perDayLeftCents / 100)}`} style={styles.inline}>
          {money('budget-per-day', pace.perDayLeftCents)}<Text style={[styles.word, { color: c.text }]}>{t('wallet.aDay')}</Text>
        </View>}
        {near && <View testID="budget-status" style={styles.inline}>
          <Ionicons name="warning-outline" size={14} color={c.warning} /><Text style={[styles.word, { color: c.warning }]}>{t('wallet.nearBudget')}</Text>
        </View>}
      </View>}
    </View>
    <View style={styles.barBlock}>
      {/* The fill is the budget used; the marker is how much of the period has gone by the end of today. */}
      <View testID="budget-pace" accessible accessibilityRole="text" accessibilityLabel={paceLabel} style={[styles.track, { backgroundColor: c.track }]}>
        <View testID="budget-pace-fill" style={[styles.fill, { width: `${Math.min(1, fraction) * 100}%`, backgroundColor: BAR_FILL[status] }]} />
        {!past && <View testID="budget-pace-marker" style={[styles.marker, { left: `${pace.timeFraction * 100}%`, backgroundColor: c.marker }]} />}
      </View>
      <View style={styles.ends}>
        <FinanceNumber testID="budget-spent" fit numberOfLines={1} accessibilityLabel={`${t('wallet.spentShort')}, ${spent}`} style={[styles.lineValue, styles.shrink, { color: c.text }]}>{summary.spentCents > 0 ? `\u2212${spent}` : spent}</FinanceNumber>
        {/* Manage budget, showing the budget amount (2026-12-22: Budget left the shortcut row); an earlier period is read-only. */}
        {past ? <View style={styles.inline}>
          <Text style={[styles.word, { color: c.muted }]}>{t('wallet.budgetShort')}</Text><FinanceNumber testID="budget-amount" style={[styles.chipText, { color: c.text }]}>{budget}</FinanceNumber>
        </View> : <Pressable testID="budget-manage" accessibilityRole="button" accessibilityLabel={`${t('budget.manage')}, ${budget}`} onPress={onSetBudget} hitSlop={6}
          style={({ pressed }) => [styles.chip, styles.shrink, { backgroundColor: c.chip }, pressed && styles.pressed]}>
          <Text style={[styles.chipLabel, { color: c.muted }]}>{t(over ? 'wallet.adjustShort' : 'wallet.budgetShort')}</Text>
          <FinanceNumber testID="budget-amount" fit numberOfLines={1} style={[styles.chipText, styles.shrink, { color: c.text }]}>{budget}</FinanceNumber>
          {!narrow && <Ionicons name="chevron-forward" size={14} color={c.text} />}
        </Pressable>}
      </View>
    </View>
    {hint}
  </View>;
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.radiusLg, padding: spacing.space4, gap: spacing.space3 },
  // In the deck the card fills the standard height and spreads its parts, so no band of empty space sits at the foot.
  embedded: { padding: spacing.space4, paddingTop: spacing.space2, gap: spacing.space2, minHeight: STANDARD_DECK_CARD_HEIGHT, justifyContent: 'space-between' },
  message: { flex: 1, minHeight: 96, justifyContent: 'center', alignItems: 'flex-start', gap: spacing.space2 },
  muted: { ...typography.body, lineHeight: 22 },
  link: { minHeight: 44, justifyContent: 'center' }, linkText: { ...typography.body, fontWeight: '600' },
  block: { gap: spacing.space1 },
  amountRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.space1 }, amountFit: { flexShrink: 1, minWidth: 0 },
  amountWord: { fontSize: 17, lineHeight: 22, fontWeight: '600', marginBottom: 5 }, amountWordSmall: { fontSize: 13, lineHeight: 18, marginBottom: 7 }, shrink: { flexShrink: 1, minWidth: 0 },
  subRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: spacing.space3 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.space1 }, word: { ...typography.label, fontWeight: '600' },
  barBlock: { gap: spacing.space3 }, ends: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.space2, minHeight: 32 },
  label: { ...typography.label }, primary: { ...typography.numeric, fontSize: 32 },
  chip: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 2, paddingLeft: spacing.space3, paddingRight: spacing.space2, borderRadius: radius.radiusFull },
  chipText: { ...typography.label, fontWeight: '700' }, chipLabel: { ...typography.label, marginRight: spacing.space1 }, pressed: { opacity: 0.75 },
  track: { height: 10, borderRadius: radius.radiusFull, overflow: 'visible', justifyContent: 'center' },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: radius.radiusFull },
  marker: { position: 'absolute', width: 3, height: 18, marginLeft: -1.5, borderRadius: 2 },
  stats: { flexDirection: 'row', gap: spacing.space3 }, stat: { flex: 1, minWidth: 0, gap: 2 },
  small: { ...typography.label }, lineValue: { fontSize: 16, fontWeight: '700' },
  setBudget: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.space1, paddingHorizontal: spacing.space4 },
});
