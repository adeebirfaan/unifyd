import { View } from 'react-native';

import { IconQuickActions } from '@/components/IconQuickActions';
import type { IconQuickAction } from '@/components/IconQuickActions';
import { formatRinggit } from '@/lib/expenseHistory';
import type { FinancePlans } from '@/hooks/useFinancePlans';
import { useI18n } from '@/providers/LanguageProvider';

/**
 * Finance's one row of four round shortcuts (2026-12-22, owner request: the page was crowded): Add expense, Scan receipt,
 * Subscriptions and Split bills, in the same style as the other modules' shortcuts. Budget moved to the Overview card's Budget tile and All expenses
 * to "View all", so nothing is offered twice. Subscriptions carries a count of renewals this week and Split bills a dot
 * while someone owes the student (`useFinancePlans`; never part of spending totals); the hint says the same in words.
 * A source that failed to load shows no badge.
 */
export function FinanceQuickActions({ plans, onAddExpense, onScan, onSplitBills, onSubscriptions }: {
  plans: FinancePlans; onAddExpense: () => void; onScan: () => void; onSplitBills: () => void; onSubscriptions: () => void;
}) {
  const { t } = useI18n();
  const renewals = plans.renewals;
  const owed = plans.owedCents;
  const renewHint = renewals === null ? undefined : renewals.length === 0 ? t('wallet.tileRenewNone')
    : renewals.length === 1 ? t('wallet.tileRenewOne') : t('wallet.tileRenewMany', { count: renewals.length });
  const owedHint = owed === null ? undefined : owed > 0 ? `${formatRinggit(owed / 100)} ${t('wallet.tileOwed')}` : t('wallet.tileOwedNone');
  const actions: IconQuickAction[] = [
    { key: 'add', icon: 'add', label: t('wallet.actionAdd'), a11y: t('wallet.add'), onPress: onAddExpense, primary: true },
    { key: 'scan', icon: 'scan-outline', label: t('wallet.actionScan'), a11y: t('scan.entry'), onPress: onScan },
    { key: 'subscriptions', icon: 'repeat-outline', label: t('subscription.entry'), a11y: t('subscription.entry'), hint: renewHint, onPress: onSubscriptions,
      badge: renewals && renewals.length > 0 ? (renewals.length > 9 ? '9+' : String(renewals.length)) : undefined },
    { key: 'split', icon: 'people-outline', label: t('split.entry'), a11y: t('split.entry'), hint: owedHint, onPress: onSplitBills,
      badge: owed !== null && owed > 0 ? '' : undefined },
  ];
  return <View testID="finance-quick-actions"><IconQuickActions actions={actions} testIDPrefix="quick" /></View>;
}
