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
 * The first thing on Wallet, in the order a student asks (2026-12-06 revamp): how much is left to spend, whether
 * spending keeps pace with the period (a bar of budget used with a marker for today), then three figures: per day
 * left (or days left / daily average), budget and spent. A "swipe for more" hint may sit at the foot.
 * Only the primary amount rolls (AnimatedMoneyAmount, reduced-motion aware). Every value comes from
 * `calculateBudgetSummary` and `periodPace`; nothing is recalculated here, and nothing is projected.
 */
export function FinanceOverviewCard({ period, summary, pace, state, memoryKey, onRetry, onSetBudget, embedded = false, play = true, past = false, hint }: {
  period: BudgetPeriodType; summary: Summary; pace: PeriodPace; state: 'loading' | 'ready' | 'error'; memoryKey: string; onRetry: () => void; onSetBudget: () => void;
  /** Inside the Finance deck, on the Home overview's brand gradient: no own surface, white text, the deck's full height. */
  embedded?: boolean;
  /** Whether the primary amount may roll (false while the card waits behind the deck's front card). */
  play?: boolean;
  /** An earlier week or month: "this period" wording, no marker for today, and no Set budget action. */
  past?: boolean;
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
    text: colors.white, muted: 'rgba(255,255,255,0.85)', accent: colors.white, track: 'rgba(255,255,255,0.28)', tile: 'rgba(255,255,255,0.14)',
    error: '#FFD5D0', warning: '#FFE08A', marker: colors.white,
  } : {
    text: tokens.cardText, muted: tokens.cardMutedText, accent: tokens.brandCyan, track: tokens.cardElevated, tile: tokens.cardElevated,
    error: tokens.cardErrorText, warning: tokens.cardWarningText, marker: tokens.cardText,
  };
  const card = embedded ? styles.embedded : [styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }];

  if (state !== 'ready') {
    return <View testID="budget-summary" style={card}>
      {state === 'loading' ? <View style={styles.message}><ActivityIndicator color={c.accent} /><Text style={[styles.muted, { color: c.muted }]}>{t('budget.summaryLoading')}</Text></View>
        : <View style={styles.message}>
          <Text style={[styles.muted, { color: c.error }]} accessibilityRole="alert">{t('budget.summaryError')}</Text>
          <Pressable accessibilityRole="button" onPress={onRetry} style={styles.link}><Text style={[styles.linkText, { color: c.accent }]}>{t('wallet.retry')}</Text></Pressable>
        </View>}
      {hint}
    </View>;
  }

  const spent = formatRinggit(summary.spentCents / 100);
  const tile = (key: string, label: string, value: ReactNode) => <View key={key} style={[styles.tile, { backgroundColor: c.tile }]}>
    <Text numberOfLines={1} style={[styles.tileLabel, { color: c.muted }]}>{label}</Text>{value}
  </View>;
  const money = (testID: string, cents: number) => <FinanceNumber fit testID={testID} style={[styles.tileValue, { color: c.text }]}>{formatRinggit(cents / 100)}</FinanceNumber>;
  const daysLeftTile = tile('daysLeft', t('wallet.daysLeft'), <Text testID="budget-days-left" style={[styles.tileValue, styles.tileCount, { color: c.text }]}>{pace.daysLeft}</Text>);
  const dailyTile = tile('daily', t('wallet.dailyAverageShort'), money('budget-daily-average', Math.round(summary.dailyAverage * 100)));

  if (status === 'noBudget') {
    const spentLabel = t(past ? 'wallet.spentPast' : monthly ? 'wallet.spentMonthly' : 'wallet.spentWeekly');
    return <View testID="budget-summary" style={card}>
      <View style={styles.block}>
        <Text style={[styles.label, { color: c.muted }]}>{spentLabel}</Text>
        <AnimatedMoneyAmount testID="budget-spent" play={play} cents={summary.spentCents} memoryKey={`${memoryKey}:spent`} accessibilityLabel={`${spentLabel}, ${spent}`} style={[styles.primary, { color: c.text }]} />
      </View>
      <View style={styles.noBudget}>
        <Ionicons name="flag-outline" size={18} color={c.muted} />
        <Text style={[styles.small, styles.flex, { color: c.muted }]}>{t(past ? 'budget.noBudgetPast' : 'budget.noBudget')}</Text>
        {!past && <Pressable accessibilityRole="button" onPress={onSetBudget} style={[buttonStyle(embedded ? 'onColor' : 'secondary', tokens), styles.setBudget]}>
          <Ionicons name="add" size={18} color={buttonColors(embedded ? 'onColor' : 'secondary', tokens).text} /><Text style={[styles.linkText, { color: buttonColors(embedded ? 'onColor' : 'secondary', tokens).text }]}>{t('wallet.setBudgetAction')}</Text>
        </Pressable>}
      </View>
      <View style={styles.tiles}>{[dailyTile, ...(!past ? [daysLeftTile] : [])]}</View>
      {hint}
    </View>;
  }

  const over = status === 'over';
  const tone = over ? c.error : status === 'near' ? c.warning : c.accent;
  const balance = formatRinggit(Math.abs(summary.balanceCents ?? 0) / 100);
  const label = over ? t('budget.overBudget') : t(past ? 'wallet.availablePast' : monthly ? 'wallet.availableMonthly' : 'wallet.availableWeekly');
  const fraction = usageFraction(summary) ?? 0;
  const percent = formatPercentage(summary.percentageUsed ?? 0);
  // Ahead of pace: more of the budget used than of the period gone (a plain comparison, never a forecast).
  const ahead = !past && fraction > pace.timeFraction;
  const paceWord = past ? null : over ? null : ahead ? t(monthly ? 'wallet.paceAheadMonthly' : 'wallet.paceAheadWeekly') : t('wallet.paceOnTrack');
  const paceLabel = past ? t('wallet.usedPastA11y', { percent }) : t('wallet.paceA11y', { percent, day: pace.elapsedDays, total: pace.totalDays });

  return <View testID="budget-summary" style={card}>
    <View testID={over ? 'budget-overspent' : 'budget-remaining'} style={styles.block}>
      <View style={styles.labelRow}>
        <Text style={[styles.label, styles.flex, { color: c.muted }]}>{label}</Text>
        {status !== 'healthy' && <View testID="budget-status" style={[styles.pill, { backgroundColor: 'rgba(0,0,0,0.22)' }]}>
          <Ionicons name={over ? 'alert-circle-outline' : 'warning-outline'} size={14} color={tone} />
          <Text style={[styles.pillText, { color: tone }]}>{over ? t('budget.overBudget') : t('wallet.nearBudget')}</Text>
        </View>}
      </View>
      <AnimatedMoneyAmount play={play} cents={Math.abs(summary.balanceCents ?? 0)} memoryKey={`${memoryKey}:${over ? 'over' : 'available'}`} accessibilityLabel={`${label}, ${balance}`} style={[styles.primary, { color: over ? c.error : c.text }]} />
    </View>
    {/* Pace: the fill is the budget used; the marker is how much of the period has gone by the end of today. */}
    <View accessible accessibilityRole="text" accessibilityLabel={paceWord ? `${paceLabel}. ${paceWord}` : paceLabel} style={styles.paceBlock}>
      <View style={[styles.track, { backgroundColor: c.track }]}>
        <View testID="budget-pace-fill" style={[styles.fill, { width: `${Math.min(1, fraction) * 100}%`, backgroundColor: tone }]} />
        {!past && <View testID="budget-pace-marker" style={[styles.marker, { left: `${pace.timeFraction * 100}%`, backgroundColor: c.marker }]} />}
      </View>
      <View style={styles.paceRow}>
        <View style={styles.used}>
          <FinanceNumber testID="budget-used" style={[styles.small, { color: c.text }]}>{percent}</FinanceNumber>
          <Text numberOfLines={1} style={[styles.small, styles.flexShrink, { color: c.muted }]}>{paceWord ? `${t('wallet.usedShort')} · ${paceWord}` : t('wallet.usedShort')}</Text>
        </View>
        {!past && <Text style={[styles.small, { color: c.muted }]}>{t('wallet.dayOf', { day: pace.elapsedDays, total: pace.totalDays })}</Text>}
      </View>
    </View>
    <View style={styles.tiles}>
      {past ? dailyTile : pace.perDayLeftCents !== null ? tile('perDay', t('wallet.perDayLeft'), money('budget-per-day', pace.perDayLeftCents)) : daysLeftTile}
      {tile('budget', t('wallet.budgetShort'), money('budget-amount', summary.budgetCents ?? 0))}
      {tile('spent', t('wallet.spentShort'), money('budget-spent', summary.spentCents))}
    </View>
    {hint}
  </View>;
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.radiusLg, padding: spacing.space4, gap: spacing.space3 },
  // In the deck the card fills the standard height and spreads its parts, so no band of empty space sits at the foot.
  embedded: { padding: spacing.space4, gap: spacing.space3, minHeight: STANDARD_DECK_CARD_HEIGHT, justifyContent: 'space-between' },
  message: { flex: 1, minHeight: 96, justifyContent: 'center', alignItems: 'flex-start', gap: spacing.space2 },
  muted: { ...typography.body, lineHeight: 22 }, flex: { flex: 1 },
  link: { minHeight: 44, justifyContent: 'center' }, linkText: { ...typography.body, fontWeight: '600' },
  block: { gap: spacing.space1 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2, minHeight: 22 },
  label: { ...typography.label }, primary: { ...typography.numeric, fontSize: 32 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: spacing.space1, paddingHorizontal: spacing.space2, paddingVertical: 2, borderRadius: radius.radiusFull },
  pillText: { ...typography.label, fontWeight: '600' },
  paceBlock: { gap: spacing.space2 },
  track: { height: 10, borderRadius: radius.radiusFull, overflow: 'visible', justifyContent: 'center' },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: radius.radiusFull },
  marker: { position: 'absolute', width: 3, height: 18, marginLeft: -1.5, borderRadius: 2 },
  paceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.space2, flexWrap: 'wrap' },
  small: { ...typography.label }, flexShrink: { flexShrink: 1 },
  used: { flexDirection: 'row', alignItems: 'center', gap: spacing.space1, flexShrink: 1 },
  tiles: { flexDirection: 'row', gap: spacing.space2 },
  tile: { flex: 1, minWidth: 0, borderRadius: radius.radiusMd, paddingHorizontal: 10, paddingVertical: spacing.space2, gap: 2 },
  tileLabel: { fontSize: 12, lineHeight: 16 },
  tileValue: { fontSize: 15 }, tileCount: { fontWeight: '600', lineHeight: 20 },
  noBudget: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2 },
  setBudget: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.space1, paddingHorizontal: spacing.space4 },
});
