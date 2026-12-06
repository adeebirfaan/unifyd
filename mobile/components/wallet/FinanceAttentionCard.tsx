import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/AppText';

import { STANDARD_DECK_CARD_HEIGHT } from '@/components/home/InsightDeck';
import { radius, spacing, typography } from '@/constants/theme';
import type { BudgetPeriodType } from '@/lib/budgetPeriod';
import { formatPercentage } from '@/lib/budgetSummary';
import { formatRinggit } from '@/lib/expenseHistory';
import type { AttentionItem, CalmItem } from '@/lib/walletOverview';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

type IconName = ComponentProps<typeof Ionicons>['name'];

/**
 * What needs the student, most urgent first (2026-12-06 revamp): over or near the budget, the next renewal by name
 * and when, then money owed. Each item is a headline, one detail line, and a way in. Under them, the checks that need
 * nothing ("No renewals in the next 7 days") make the card a full status. Renders nothing when nothing needs action.
 */
export function FinanceAttentionCard({ items, calm = [], period, onBudget, onSubscriptions, onSplitBills, embedded = false }: {
  items: readonly AttentionItem[]; calm?: readonly CalmItem[]; period: BudgetPeriodType; onBudget: () => void; onSubscriptions: () => void; onSplitBills: () => void;
  /** Inside the Finance deck, whose card supplies the surface (a blue shade) and the full height. */
  embedded?: boolean;
}) {
  const { tokens } = useAppearance();
  const { t } = useI18n();
  if (!items.length) return null;
  const monthly = period === 'monthly';
  const renewalHeadline = (name: string, days: number) => days < 0 ? t('wallet.renewPassed', { name }) : days === 0 ? t('wallet.renewToday', { name })
    : days === 1 ? t('wallet.renewTomorrow', { name }) : t('wallet.renewIn', { name, count: days });
  const issue = (item: AttentionItem): { icon: IconName; tone: string; headline: string; detail: string; onPress: () => void } => {
    switch (item.kind) {
      case 'overBudget': return { icon: 'alert-circle-outline', tone: tokens.cardErrorText, onPress: onBudget, headline: t('budget.overBudget'),
        detail: t(monthly ? 'wallet.attentionOverMonthly' : 'wallet.attentionOverWeekly', { amount: formatRinggit(item.overCents / 100) }) };
      case 'nearBudget': return { icon: 'warning-outline', tone: tokens.cardWarningText, onPress: onBudget, headline: t('wallet.nearBudget'),
        detail: t(monthly ? 'wallet.attentionNearMonthly' : 'wallet.attentionNearWeekly', { percent: formatPercentage(item.percent) }) };
      case 'renewals': return { icon: 'repeat-outline', tone: tokens.brandCyan, onPress: onSubscriptions, headline: renewalHeadline(item.nextName, item.nextDays),
        detail: item.count === 1 ? t('finance.renewalsOne') : t('finance.renewalsMany', { count: item.count }) };
      case 'owed': return { icon: 'people-outline', tone: tokens.brandCyan, onPress: onSplitBills,
        headline: t('finance.owed', { amount: formatRinggit(item.cents / 100) }), detail: t('wallet.attentionOwedDetail') };
    }
  };
  const quiet = (item: CalmItem): { text: string; onPress: () => void } => {
    switch (item.kind) {
      case 'budgetOk': return { text: t('wallet.calmBudget', { percent: formatPercentage(item.percent) }), onPress: onBudget };
      case 'noBudget': return { text: t('budget.noBudget'), onPress: onBudget };
      case 'noRenewals': return { text: t('wallet.calmRenewals'), onPress: onSubscriptions };
      case 'nothingOwed': return { text: t('wallet.calmOwed'), onPress: onSplitBills };
    }
  };
  const title = t('wallet.attentionTitle');
  const separate = items.some((item) => item.kind === 'renewals' || item.kind === 'owed');
  return <View testID="finance-attention" style={embedded ? styles.embedded : [styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
    <View style={styles.titleRow}>
      <Text accessibilityRole="header" accessibilityLabel={`${title}, ${items.length}`} style={[styles.title, { color: tokens.cardText }]}>{title}</Text>
      <View style={[styles.count, { backgroundColor: tokens.cardElevated }]}><Text style={[styles.countText, { color: tokens.cardText }]}>{items.length}</Text></View>
    </View>
    <View style={styles.list}>
      {items.map((item) => {
        const { icon, tone, headline, detail, onPress } = issue(item);
        return <Pressable key={item.kind} testID={`attention-${item.kind}`} accessibilityRole="button" accessibilityLabel={`${headline}. ${detail}`} onPress={onPress}
          style={({ pressed }) => [styles.row, { backgroundColor: tokens.cardElevated }, pressed && styles.pressed]}>
          <View style={[styles.icon, { borderColor: tone }]}><Ionicons name={icon} size={18} color={tone} /></View>
          <View style={styles.copy}>
            <Text testID={`attention-${item.kind}-text`} numberOfLines={2} style={[styles.headline, { color: tokens.cardText }]}>{headline}</Text>
            <Text numberOfLines={2} style={[styles.detail, { color: tokens.cardMutedText }]}>{detail}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={tokens.cardMutedText} />
        </Pressable>;
      })}
      {calm.map((item) => {
        const { text, onPress } = quiet(item);
        return <Pressable key={item.kind} testID={`attention-calm-${item.kind}`} accessibilityRole="button" accessibilityLabel={text} onPress={onPress}
          style={({ pressed }) => [styles.calm, pressed && styles.pressed]}>
          <Ionicons name="checkmark-circle-outline" size={18} color={tokens.cardMutedText} />
          <Text numberOfLines={1} style={[styles.detail, styles.flex, { color: tokens.cardMutedText }]}>{text}</Text>
        </Pressable>;
      })}
    </View>
    {separate ? <Text style={[styles.note, { color: tokens.cardMutedText }]}>{t('finance.summaryNote')}</Text> : <View />}
  </View>;
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.radiusLg, padding: spacing.space4, gap: spacing.space3 },
  // In the deck the card fills the standard height and spreads its parts.
  embedded: { padding: spacing.space4, gap: spacing.space3, minHeight: STANDARD_DECK_CARD_HEIGHT, justifyContent: 'space-between' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2 },
  title: { ...typography.body, fontWeight: '600' },
  count: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  countText: { fontSize: 12, fontWeight: '700' },
  list: { gap: spacing.space2 },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: spacing.space3, paddingVertical: spacing.space2, paddingHorizontal: spacing.space3, borderRadius: radius.radiusMd },
  icon: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, minWidth: 0, gap: 1 },
  headline: { ...typography.body, fontSize: 15, fontWeight: '600', lineHeight: 20 },
  detail: { ...typography.label, lineHeight: 17 },
  calm: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.space2, paddingHorizontal: spacing.space3 },
  flex: { flex: 1 },
  pressed: { opacity: 0.75 },
  note: { fontSize: 12, lineHeight: 16 },
});
