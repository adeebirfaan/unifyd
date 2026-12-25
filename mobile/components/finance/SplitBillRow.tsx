import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/AppText';
import { FinanceNumber } from '@/components/FinanceNumber';
import { categoryIcons } from '@/components/wallet/ExpenseHistoryRow';
import { categoryPalette, radius, spacing, typography } from '@/constants/theme';
import { formatExpenseDate, formatRinggit } from '@/lib/expenseHistory';
import { isBillSettled, outstandingCents } from '@/lib/splitBills';
import type { SplitBillRecord } from '@/lib/splitBills';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

/** Open or Settled, shown with an icon and words, never colour alone. */
export function SettlementBadge({ settled }: { settled: boolean }) {
  const { tokens, onShade } = useAppearance();
  const { t } = useI18n();
  // White on a blue card, where green would be hard to read (`brandCyan` is already white there).
  const color = settled && !onShade ? tokens.successText : tokens.brandCyan;
  return <View style={[styles.badge, { backgroundColor: tokens.cardElevated }]}>
    <Ionicons name={settled ? 'checkmark-circle-outline' : 'time-outline'} size={14} color={color} />
    <Text style={[styles.badgeText, { color }]}>{t(settled ? 'split.settled' : 'split.openBadge')}</Text>
  </View>;
}

/**
 * One bill on a single compact line (2026-12-06 refinement): category icon, title, date and "1 of 3 paid",
 * with what is still owed (or a Settled mark) on the right. Rows sit together in one card; `first` drops the divider.
 */
export function SplitBillRow({ bill, onPress, first = false }: { bill: SplitBillRecord; onPress: () => void; first?: boolean }) {
  const { tokens } = useAppearance();
  const { language, t } = useI18n();
  // The category's own colour in a soft circle, as on the expense rows (2026-12-25); blue only without a category.
  const tint = bill.category ? categoryPalette[bill.category] : null;
  const settled = isBillSettled(bill.split_bill_participants);
  const owed = outstandingCents(bill.split_bill_participants);
  const others = bill.split_bill_participants.filter((participant) => !participant.is_self);
  const paid = others.filter((participant) => participant.is_settled).length;
  return <Pressable testID={`split-bill-${bill.id}`} accessibilityRole="button" accessibilityLabel={t('split.openBill', { title: bill.title })} onPress={onPress}
    style={({ pressed }) => [styles.row, !first && { borderTopWidth: 1, borderTopColor: tokens.border }, pressed && { backgroundColor: tokens.cardElevated }]}>
    <View style={[styles.icon, { backgroundColor: tint ? `${tint}24` : tokens.cardElevated }]}><Ionicons name={bill.category ? categoryIcons[bill.category] : 'people-outline'} size={20} color={tint ?? tokens.brandCyan} /></View>
    <View style={styles.main}>
      <Text style={[styles.title, { color: tokens.cardText }]} numberOfLines={1}>{bill.title}</Text>
      <Text style={[styles.meta, { color: tokens.cardMutedText }]} numberOfLines={1}>{formatExpenseDate(bill.bill_date, language)} · {t('split.paidOf', { paid, total: others.length })}</Text>
    </View>
    {settled ? <View style={styles.settled}><Ionicons name="checkmark-circle" size={16} color={tokens.successText} /><Text style={[styles.settledText, { color: tokens.successText }]}>{t('split.settled')}</Text></View>
      : <View style={styles.right}><FinanceNumber style={[styles.amount, { color: tokens.cardText }]}>{formatRinggit(owed / 100)}</FinanceNumber><Text style={[styles.meta, { color: tokens.cardMutedText }]}>{t('split.owes')}</Text></View>}
    <Ionicons name="chevron-forward" size={18} color={tokens.cardMutedText} />
  </Pressable>;
}

const styles = StyleSheet.create({
  row: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: spacing.space3, paddingHorizontal: spacing.space4, paddingVertical: spacing.space3 },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  main: { flex: 1, gap: 2 }, title: { ...typography.body, fontWeight: '600' }, meta: { ...typography.label, lineHeight: 18 },
  right: { alignItems: 'flex-end', gap: 1 }, amount: { fontSize: 16 },
  settled: { flexDirection: 'row', alignItems: 'center', gap: spacing.space1 }, settledText: { ...typography.label, fontWeight: '600' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: spacing.space1, paddingHorizontal: spacing.space2, paddingVertical: spacing.space1, borderRadius: radius.radiusFull }, badgeText: { ...typography.label },
});
