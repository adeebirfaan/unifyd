import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/AppText';

import { colors, radius, spacing, typography } from '@/constants/theme';
import type { BudgetPeriodType } from '@/lib/budgetPeriod';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

/**
 * The period the Finance overview shows, as two small pills on its blue card (2026-12-22, moved from under the deck):
 * ‹ month › steps back through earlier weeks or months (the label returns to now when tapped), and Week | Month
 * switches the period type. White on the brand gradient, every target at least 44 pt tall.
 */
export function FinancePeriodPill({ period, label, past, atLimit, onStep, onNow, onPeriod }: {
  period: BudgetPeriodType; label: string; past: boolean; atLimit: boolean;
  onStep: (by: number) => void; onNow: () => void; onPeriod: (period: BudgetPeriodType) => void;
}) {
  const { t } = useI18n();
  const { tokens } = useAppearance();
  const monthly = period === 'monthly';
  const faint = 'rgba(255,255,255,0.4)';
  return <View style={styles.row}>
    <View style={[styles.pill, styles.nav]}>
      <Pressable testID="wallet-period-prev" accessibilityRole="button" accessibilityLabel={t(monthly ? 'wallet.previousMonth' : 'wallet.previousWeek')} accessibilityState={{ disabled: atLimit }}
        disabled={atLimit} hitSlop={{ left: 8, top: 2, bottom: 2 }} onPress={() => onStep(-1)} style={({ pressed }) => [styles.arrow, pressed && styles.pressed]}>
        <Ionicons name="chevron-back" size={18} color={atLimit ? faint : colors.white} />
      </Pressable>
      <Pressable testID="wallet-period-current" disabled={!past} accessibilityRole={past ? 'button' : 'text'}
        accessibilityLabel={past ? `${label}. ${t(monthly ? 'wallet.backToThisMonth' : 'wallet.backToThisWeek')}` : label} onPress={onNow} style={styles.label}>
        <Text testID="wallet-period-range" numberOfLines={1} style={[styles.text, past && styles.pastText]}>{label}</Text>
      </Pressable>
      <Pressable testID="wallet-period-next" accessibilityRole="button" accessibilityLabel={t(monthly ? 'wallet.nextMonth' : 'wallet.nextWeek')} accessibilityState={{ disabled: !past }}
        disabled={!past} hitSlop={{ right: 8, top: 2, bottom: 2 }} onPress={() => onStep(1)} style={({ pressed }) => [styles.arrow, pressed && styles.pressed]}>
        <Ionicons name="chevron-forward" size={18} color={past ? colors.white : faint} />
      </Pressable>
    </View>
    <View style={[styles.pill, styles.switch]}>
      {(['weekly', 'monthly'] as const).map((choice) => {
        const selected = period === choice;
        return <Pressable key={choice} accessibilityRole="button" accessibilityLabel={t(`budget.${choice}`)} accessibilityState={{ selected }}
          hitSlop={{ top: 4, bottom: 4 }} onPress={() => { if (!selected) onPeriod(choice); }} style={[styles.choice, selected && styles.selected]}>
          <Text style={[styles.text, selected ? { color: tokens.brandBlue } : styles.idleText]}>{t(choice === 'weekly' ? 'wallet.weekShort' : 'wallet.monthShort')}</Text>
        </Pressable>;
      })}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.space2 },
  pill: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.radiusFull, backgroundColor: 'rgba(255,255,255,0.16)' },
  nav: { flexShrink: 1, minWidth: 0 },
  switch: { padding: 2, flexShrink: 0 },
  arrow: { width: 32, height: 44, alignItems: 'center', justifyContent: 'center' },
  label: { minHeight: 44, justifyContent: 'center', flexShrink: 1, minWidth: 0 },
  text: { ...typography.label, fontWeight: '600', color: colors.white },
  pastText: { textDecorationLine: 'underline' },
  choice: { minHeight: 40, minWidth: 44, paddingHorizontal: spacing.space3, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center' },
  selected: { backgroundColor: colors.white },
  idleText: { color: 'rgba(255,255,255,0.9)' },
  pressed: { opacity: 0.7 },
});
