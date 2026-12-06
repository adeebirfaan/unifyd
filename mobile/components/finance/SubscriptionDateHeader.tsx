import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/AppText';

import { spacing, typography } from '@/constants/theme';
import { formatExpenseDate, formatExpenseDateLong } from '@/lib/expenseHistory';
import { renewalDay } from '@/lib/subscriptions';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

/**
 * A renewal-date heading in the style of Wallet's `ExpenseDateHeader`: "Today", "Tomorrow", "Yesterday", or the
 * date with its year. Unlike expenses there is no total, because plans billed weekly, monthly, and yearly do not
 * add up to a meaningful day total. `onCard` is for headers inside the dark sheet.
 */
export function SubscriptionDateHeader({ date, todayISO, onCard = false }: { date: string; todayISO: string; onCard?: boolean }) {
  const { tokens } = useAppearance();
  const { language, t } = useI18n();
  const relative = renewalDay(date, todayISO);
  const label = relative === 'today' ? t('subscription.dayToday') : relative === 'tomorrow' ? t('subscription.dayTomorrow')
    : relative === 'yesterday' ? t('subscription.dayYesterday') : formatExpenseDate(date, language);
  return <View testID={`subscription-day-${date}`} accessible accessibilityRole="header" accessibilityLabel={t('subscription.dayGroupA11y', { date: formatExpenseDateLong(date, language) })}
    style={[styles.row, onCard && { backgroundColor: tokens.cardBackground }]}>
    <Text style={[styles.label, { color: onCard ? tokens.cardMutedText : tokens.mutedText }]}>{label}</Text>
  </View>;
}


const styles = StyleSheet.create({
  // Same spacing and type as Wallet's day headers.
  row: { flexDirection: 'row', alignItems: 'center', paddingTop: spacing.space3, paddingBottom: spacing.space2 },
  label: { ...typography.label, fontWeight: '700' },
});
