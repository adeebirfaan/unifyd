import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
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

type Summary = ReturnType<typeof calculateBudgetSummary>;

/**
 * The first thing on Finance (2026-12-22 refinement, lecturer feedback "too crowded"): the period pills, then only
 * three things: what is left (large), a bar of the budget used with a marker for today, and two labelled columns
 * (Spent, Per day left; text was too cramped as sentences). A "Budget RM 500.00 ›" chip opens Manage budget ("Adjust …" when over); near the
 * limit the label turns amber ("Almost used up") instead of a separate tag; without a budget, columns for the daily average and days left, and a full-width "Set a budget" button. The day count, daily average and pace live on the Budget page. A "swipe for more"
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
  const status = budgetStatus(summary);
  const monthly = period === 'monthly';
  // On the blue gradient, text is white (as on the Home overview card); "near" and "over" use light amber and red that
  // keep their contrast on blue, and words always carry the meaning too.
  const c = embedded ? {
    text: colors.white, muted: 'rgba(255,255,255,0.85)', accent: colors.white, track: 'rgba(255,255,255,0.28)', chip: 'rgba(255,255,255,0.16)',
    error: '#FFD5D0', warning: '#FFE08A', marker: colors.white,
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
  const tone = over ? c.error : status === 'near' ? c.warning : c.accent;
  const balance = formatRinggit(Math.abs(summary.balanceCents ?? 0) / 100);
  const budget = formatRinggit((summary.budgetCents ?? 0) / 100);
  const near = status === 'near';
  // Near the limit the label itself says so (in amber), instead of a separate tag beside the amount.
  const label = over ? t('budget.overBudget') : near ? t('wallet.nearBudget') : t(past ? 'wallet.availablePast' : monthly ? 'wallet.availableMonthly' : 'wallet.availableWeekly');
  const fraction = usageFraction(summary) ?? 0;
  const percent = formatPercentage(summary.percentageUsed ?? 0);
  const paceLabel = past ? t('wallet.usedPastA11y', { percent }) : t('wallet.paceA11y', { percent, day: pace.elapsedDays, total: pace.totalDays });

  return <View testID="budget-summary" style={card}>
    {periodControls}
    <View testID={over ? 'budget-overspent' : 'budget-remaining'} style={styles.block}>
      <View style={styles.labelRow}>
        <View testID={near ? 'budget-status' : undefined} style={[styles.labelText, styles.flex]}>
          {near && <Ionicons name="warning-outline" size={14} color={c.warning} />}
          <Text numberOfLines={1} style={[styles.label, styles.flex, { color: near ? c.warning : c.muted }]}>{label}</Text>
        </View>
        {/* Manage budget, showing the budget amount (2026-12-22: Budget left the shortcut row); an earlier period is read-only. */}
        {!past && <Pressable testID="budget-manage" accessibilityRole="button" accessibilityLabel={`${t('budget.manage')}, ${budget}`} onPress={onSetBudget} hitSlop={6}
          style={({ pressed }) => [styles.chip, { backgroundColor: c.chip }, pressed && styles.pressed]}>
          <Text style={[styles.chipLabel, { color: c.muted }]}>{t(over ? 'wallet.adjustShort' : 'wallet.budgetShort')}</Text>
          <FinanceNumber testID="budget-amount" style={[styles.chipText, { color: c.text }]}>{budget}</FinanceNumber>
          <Ionicons name="chevron-forward" size={14} color={c.text} />
        </Pressable>}
      </View>
      <View style={styles.amountRow}>
        {/* The amount fits its font to its own width, so it must fill the row: sized to its content, it shrank frame by frame and the card jumped. */}
        <View style={styles.amountFill}>
          <AnimatedMoneyAmount play={play} cents={Math.abs(summary.balanceCents ?? 0)} memoryKey={`${memoryKey}:${over ? 'over' : 'available'}`} accessibilityLabel={`${label}, ${balance}`} style={[styles.primary, { color: over ? c.error : c.text }]} />
        </View>
      </View>
    </View>
    {/* The fill is the budget used; the marker is how much of the period has gone by the end of today. */}
    <View testID="budget-pace" accessible accessibilityRole="text" accessibilityLabel={paceLabel} style={[styles.track, { backgroundColor: c.track }]}>
      <View testID="budget-pace-fill" style={[styles.fill, { width: `${Math.min(1, fraction) * 100}%`, backgroundColor: tone }]} />
      {!past && <View testID="budget-pace-marker" style={[styles.marker, { left: `${pace.timeFraction * 100}%`, backgroundColor: c.marker }]} />}
    </View>
    {/* Two labelled columns: spent, and what is left per day (the budget sits on the Budget button; an earlier period has
        no button, so its budget takes the second column). */}
    <View style={styles.stats}>
      {stat(t('wallet.spentShort'), money('budget-spent', summary.spentCents))}
      {past ? stat(t('wallet.budgetShort'), money('budget-amount', summary.budgetCents ?? 0))
        : pace.perDayLeftCents !== null ? stat(t('wallet.perDayLeft'), money('budget-per-day', pace.perDayLeftCents)) : <View style={styles.stat} />}
    </View>
    {hint}
  </View>;
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.radiusLg, padding: spacing.space4, gap: spacing.space3 },
  // In the deck the card fills the standard height and spreads its parts, so no band of empty space sits at the foot.
  embedded: { padding: spacing.space4, paddingTop: spacing.space2, gap: spacing.space3, minHeight: STANDARD_DECK_CARD_HEIGHT, justifyContent: 'space-between' },
  message: { flex: 1, minHeight: 96, justifyContent: 'center', alignItems: 'flex-start', gap: spacing.space2 },
  muted: { ...typography.body, lineHeight: 22 }, flex: { flex: 1 }, amountFill: { flex: 1, minWidth: 0 },
  link: { minHeight: 44, justifyContent: 'center' }, linkText: { ...typography.body, fontWeight: '600' },
  block: { gap: spacing.space1 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2, minHeight: 32 },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2 },
  label: { ...typography.label }, primary: { ...typography.numeric, fontSize: 32 },
  chip: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 2, paddingLeft: spacing.space3, paddingRight: spacing.space2, borderRadius: radius.radiusFull },
  chipText: { ...typography.label, fontWeight: '700' }, chipLabel: { ...typography.label, marginRight: spacing.space1 }, pressed: { opacity: 0.75 },
  labelText: { flexDirection: 'row', alignItems: 'center', gap: spacing.space1 },
  track: { height: 10, borderRadius: radius.radiusFull, overflow: 'visible', justifyContent: 'center' },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: radius.radiusFull },
  marker: { position: 'absolute', width: 3, height: 18, marginLeft: -1.5, borderRadius: 2 },
  stats: { flexDirection: 'row', gap: spacing.space3 }, stat: { flex: 1, minWidth: 0, gap: 2 },
  small: { ...typography.label }, lineValue: { fontSize: 16, fontWeight: '700' },
  setBudget: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.space1, paddingHorizontal: spacing.space4 },
});
