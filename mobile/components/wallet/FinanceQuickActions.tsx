import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/AppText';
import { FinanceNumber } from '@/components/FinanceNumber';
import { IconQuickActions } from '@/components/IconQuickActions';
import type { IconQuickAction } from '@/components/IconQuickActions';
import { radius, spacing, typography } from '@/constants/theme';
import { formatRinggit } from '@/lib/expenseHistory';
import type { FinancePlans } from '@/hooks/useFinancePlans';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

/**
 * Finance's four round shortcuts (Add expense, Scan receipt, Budget, All expenses) in the shared `IconQuickActions`
 * row, then Subscriptions and Split bills as two tiles that each show one figure (AEON's account-card method, owner
 * request 2026-12-06, replacing the Split bills circle and the Subscriptions link). The figures come from
 * `useFinancePlans` and never feed spending totals; a source that failed to load shows "Tap to open" instead.
 */
export function FinanceQuickActions({ hasBudget, plans, onAddExpense, onScan, onBudget, onAllExpenses, onSplitBills, onSubscriptions }: {
  hasBudget: boolean; plans: FinancePlans; onAddExpense: () => void; onScan: () => void; onBudget: () => void; onAllExpenses: () => void; onSplitBills: () => void; onSubscriptions: () => void;
}) {
  const { t } = useI18n();
  const actions: IconQuickAction[] = [
    { key: 'add', icon: 'add', label: t('wallet.actionAdd'), a11y: t('wallet.add'), onPress: onAddExpense, primary: true },
    { key: 'scan', icon: 'scan-outline', label: t('wallet.actionScan'), a11y: t('scan.entry'), onPress: onScan },
    // The visible label stays short; screen readers hear whether a budget will be set or managed.
    { key: 'budget', icon: 'pie-chart-outline', label: t('wallet.actionBudget'), a11y: t(hasBudget ? 'budget.manage' : 'budget.set'), onPress: onBudget },
    { key: 'all', icon: 'list-outline', label: t('wallet.actionAll'), a11y: t('wallet.allExpenses'), onPress: onAllExpenses },
  ];
  const renewals = plans.renewals;
  const renewLine = renewals === null ? t('wallet.tileOpen') : renewals.length === 0 ? t('wallet.tileRenewNone')
    : renewals.length === 1 ? t('wallet.tileRenewOne') : t('wallet.tileRenewMany', { count: renewals.length });
  const owed = plans.owedCents;
  const owedText = owed === null ? t('wallet.tileOpen') : owed > 0 ? `${formatRinggit(owed / 100)} ${t('wallet.tileOwed')}` : t('wallet.tileOwedNone');
  return <View testID="finance-quick-actions" style={styles.wrap}>
    <IconQuickActions actions={actions} testIDPrefix="quick" />
    <View style={styles.tiles}>
      <PlanTile testID="quick-subscriptions" icon="repeat-outline" title={t('subscription.entry')} hint={renewLine} onPress={onSubscriptions}>
        <TileLine>{renewLine}</TileLine>
      </PlanTile>
      <PlanTile testID="quick-split" icon="people-outline" title={t('split.entry')} hint={owedText} onPress={onSplitBills}>
        {owed !== null && owed > 0
          ? <View><FinanceNumber numberOfLines={1} style={styles.amount}>{formatRinggit(owed / 100)}</FinanceNumber><TileLine>{t('wallet.tileOwed')}</TileLine></View>
          : <TileLine>{owedText}</TileLine>}
      </PlanTile>
    </View>
  </View>;
}

function TileLine({ children }: { children: ReactNode }) {
  const { tokens } = useAppearance();
  return <Text style={[styles.line, { color: tokens.cardMutedText }]}>{children}</Text>;
}

/** The title is the button's name (so "Split bills" and "Subscriptions" stay findable); the figure is its hint. */
function PlanTile({ testID, icon, title, hint, onPress, children }: {
  testID: string; icon: ComponentProps<typeof Ionicons>['name']; title: string; hint: string; onPress: () => void; children: ReactNode;
}) {
  const { tokens } = useAppearance();
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={title} accessibilityHint={hint} onPress={onPress}
      style={({ pressed }) => [styles.tile, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }, pressed && styles.pressed]}>
      <View style={[styles.icon, { backgroundColor: tokens.cardElevated }]}><Ionicons name={icon} size={16} color={tokens.pageAccent} /></View>
      <View style={styles.tileCopy}>
        <Text numberOfLines={2} style={[styles.title, { color: tokens.cardText }]}>{title}</Text>
        {children}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.space4 },
  tiles: { flexDirection: 'row', gap: spacing.space3 },
  // Compact (owner's first-screen rule: recent expenses still start on the first screen): icon beside the words.
  tile: { flex: 1, minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: spacing.space2, borderWidth: 1, borderRadius: radius.radiusMd, paddingVertical: spacing.space3, paddingHorizontal: spacing.space3 },
  tileCopy: { flex: 1, gap: 2 },
  icon: { width: 28, height: 28, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center' },
  title: { ...typography.body, fontSize: 14, fontWeight: '600' },
  line: { ...typography.label, fontWeight: '500' },
  amount: { fontSize: 17 },
  pressed: { opacity: 0.85 },
});
