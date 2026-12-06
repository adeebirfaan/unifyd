import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import { buttonColors, buttonStyle } from '@/components/AppButton';
import { Text } from '@/components/AppText';

import { FinanceNumber } from '@/components/FinanceNumber';
import { STANDARD_DECK_CARD_HEIGHT } from '@/components/home/InsightDeck';
import { categoryIcons } from '@/components/wallet/ExpenseHistoryRow';
import { categoryPalette, categoryPaletteOnShade, radius, spacing, typography } from '@/constants/theme';
import type { BudgetPeriodType } from '@/lib/budgetPeriod';
import { formatPercentage } from '@/lib/budgetSummary';
import { formatRinggit } from '@/lib/expenseHistory';
import type { CategoryChange } from '@/lib/walletOverview';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

/**
 * Where the money went in the selected period (2026-12-06 revamp): every category with spending as a ranked bar
 * (lengths compare better than donut slices, and there are only five categories, so none is hidden), with the
 * period total and the change against `compareWhen` (the same days of the period before, or the whole period before).
 */
export function SpendingBreakdownCard({ period, spentCents, categories, previousCents, compareWhen, hasBudget, hasOlderExpenses, onAddExpense, embedded = false, past = false }: {
  period: BudgetPeriodType; spentCents: number;
  /** From `categoryChanges`: largest first, each with its change (null when the comparison did not load). */
  categories: readonly CategoryChange[];
  /** Spent in the comparison window, or null when it did not load. */
  previousCents: number | null;
  /** The comparison window in words, e.g. "the same days last month". */
  compareWhen: string;
  /** True when the student has expenses outside this period, so the empty state can say they are not counted. */
  hasOlderExpenses: boolean; hasBudget: boolean; onAddExpense: () => void;
  /** Inside the Finance deck, whose card supplies the surface (a blue shade) and the full height. */
  embedded?: boolean;
  /** An earlier week or month: "By category", a plain empty line, and no Add expense action. */
  past?: boolean;
}) {
  const { tokens, onShade } = useAppearance();
  const { t } = useI18n();
  // Each category keeps its own colour for its icon and bar; on a blue shade the lighter tints keep their contrast.
  const palette = onShade ? categoryPaletteOnShade : categoryPalette;
  const title = t(past ? 'wallet.breakdownPast' : period === 'monthly' ? 'wallet.breakdownMonthly' : 'wallet.breakdownWeekly');
  const card = embedded ? styles.embedded : [styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }];

  if (spentCents <= 0) {
    return <View testID="spending-breakdown" style={[card, styles.emptyCard]}>
      <Text style={[styles.title, { color: tokens.cardText }]}>{title}</Text>
      <View style={styles.empty}>
        <View style={[styles.emptyIcon, { backgroundColor: tokens.cardElevated }]}><Ionicons name="bar-chart-outline" size={24} color={tokens.brandCyan} /></View>
        <Text style={[styles.muted, { color: tokens.cardMutedText }]}>{past ? t('wallet.breakdownEmptyPast') : hasBudget ? t('budget.budgetNoExpenses') : t(period === 'monthly' ? 'wallet.breakdownEmptyMonthly' : 'wallet.breakdownEmptyWeekly')}</Text>
        {hasOlderExpenses && !past && <Text style={[styles.hint, styles.centred, { color: tokens.cardMutedText }]}>{t('budget.periodNoExpenses')}</Text>}
      </View>
      {!past ? <Pressable accessibilityRole="button" onPress={onAddExpense} style={[buttonStyle('secondary', tokens), styles.action]}>
        <Ionicons name="add" size={18} color={buttonColors('secondary', tokens).text} /><Text style={[styles.actionText, { color: buttonColors('secondary', tokens).text }]}>{t('wallet.addFirstPeriod')}</Text>
      </Pressable> : <View />}
    </View>;
  }

  const spent = formatRinggit(spentCents / 100);
  const largest = categories[0]?.cents ?? 1;
  const changeWords = (cents: number) => cents === 0 ? t('wallet.compareNoChange', { when: compareWhen })
    : t(cents > 0 ? 'wallet.compareUp' : 'wallet.compareDown', { amount: formatRinggit(Math.abs(cents) / 100), when: compareWhen });
  // The total's change only means something when the window had spending; otherwise the line is left out.
  const totalChange = previousCents !== null && previousCents > 0 ? spentCents - previousCents : null;

  return <View testID="spending-breakdown" style={card}>
    <View style={styles.header}>
      <View style={styles.headerRow}>
        <Text accessibilityRole="header" style={[styles.title, styles.flex, { color: tokens.cardText }]}>{title}</Text>
        <FinanceNumber testID="breakdown-spent" accessibilityLabel={t('wallet.breakdownA11y', { title, amount: spent })} style={[styles.total, { color: tokens.cardText }]}>{spent}</FinanceNumber>
      </View>
      {/* Short on screen (the arrow gives the direction); the full sentence is read aloud. */}
      {totalChange !== null && <View testID="breakdown-compare" accessible accessibilityLabel={changeWords(totalChange)} style={styles.compare}>
        <Ionicons name={totalChange > 0 ? 'arrow-up' : totalChange < 0 ? 'arrow-down' : 'remove'} size={13} color={tokens.cardMutedText} />
        <Text numberOfLines={1} style={[styles.small, styles.flexShrink, { color: tokens.cardMutedText }]}>{totalChange === 0 ? t('wallet.compareNoChange', { when: compareWhen })
          : t('wallet.compareVs', { amount: formatRinggit(Math.abs(totalChange) / 100), when: compareWhen })}</Text>
      </View>}
    </View>
    <View style={styles.rows}>
      {categories.map((entry) => {
        const name = t(`expense.category.${entry.category}`);
        const amount = formatRinggit(entry.cents / 100);
        const share = formatPercentage(entry.percentage);
        // Per-category change only when last period had any spending to compare with.
        const change = entry.changeCents !== null && totalChange !== null ? entry.changeCents : null;
        const label = [`${name} ${amount}`, share, ...(change !== null ? [changeWords(change)] : [])].join(', ');
        // Only the name and amount are written; the share and change are in the accessible label (2026-12-06: fewer words).
        return <View key={entry.category} testID={`budget-category-${entry.category}`} accessible accessibilityLabel={label} style={styles.row}>
          <View style={styles.rowTop}>
            <Ionicons name={categoryIcons[entry.category]} size={16} color={palette[entry.category]} />
            <Text numberOfLines={1} style={[styles.name, styles.flex, { color: tokens.cardText }]}>{t(`expense.categoryShort.${entry.category}`)}</Text>
            <FinanceNumber style={[styles.amount, { color: tokens.cardText }]}>{amount}</FinanceNumber>
          </View>
          <View style={[styles.track, { backgroundColor: tokens.cardElevated }]}>
            <View style={[styles.fill, { width: `${Math.max(3, entry.cents / largest * 100)}%`, backgroundColor: palette[entry.category] }]} />
          </View>
        </View>;
      })}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.radiusLg, padding: spacing.space4, gap: spacing.space3 },
  // In the deck the card fills the standard height and spreads its parts.
  embedded: { padding: spacing.space4, gap: spacing.space3, minHeight: STANDARD_DECK_CARD_HEIGHT },
  emptyCard: { justifyContent: 'space-between' },
  header: { gap: 2 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2 },
  title: { ...typography.body, fontWeight: '600' }, total: { fontSize: 17 },
  compare: { flexDirection: 'row', alignItems: 'center', gap: spacing.space1 },
  flex: { flex: 1 }, flexShrink: { flexShrink: 1 }, small: { ...typography.label },
  // The rows take the card's spare height and spread evenly, so there is no empty band between the total and the bars.
  rows: { flexGrow: 1, justifyContent: 'space-evenly', gap: spacing.space3 },
  row: { gap: 6 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2 },
  name: { ...typography.label, fontWeight: '600' },
  amount: { fontSize: 14 },
  track: { height: 8, borderRadius: radius.radiusFull, overflow: 'hidden' },
  fill: { height: 8, borderRadius: radius.radiusFull },
  empty: { alignItems: 'center', gap: spacing.space2 }, muted: { ...typography.body, lineHeight: 22, textAlign: 'center' },
  emptyIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' }, centred: { textAlign: 'center' },
  hint: { ...typography.label, lineHeight: 18 },
  action: { minHeight: 44, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: spacing.space1, paddingHorizontal: spacing.space4 },
  actionText: { ...typography.body, fontWeight: '600' },
});
