import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/AppText';

import { categoryPalette, categoryPaletteOnShade, radius, spacing, typography } from '@/constants/theme';
import type { ExpenseCategory } from '@/lib/expenseForm';
import { localDateISO } from '@/lib/expenseForm';
import { FinanceNumber } from '@/components/FinanceNumber';
import { relativeDay } from '@/lib/expenseGroups';
import { formatDayMonth, formatExpenseDate, formatRinggit } from '@/lib/expenseHistory';
import type { ExpenseRecord } from '@/lib/expenseHistory';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

type IconName = ComponentProps<typeof Ionicons>['name'];

export const categoryIcons: Record<ExpenseCategory, IconName> = {
  food: 'restaurant-outline',
  transport: 'bus-outline',
  academic_materials: 'book-outline',
  personal: 'person-outline',
  other: 'ellipsis-horizontal-outline',
};

/**
 * One compact row of the Recent expenses list. Rows share one card: `first` and `last` round its
 * corners, and an inset hairline (starting at the text, not the icon) separates rows. The icon sits in a soft circle
 * of its category colour (2026-12-22). The note always stays in the screen-reader label.
 * `shortDate` (Finance home preview, no day headers there): only "Today / Yesterday / 12 Dec" under the title
 * (owner request 2026-12-23, less text); the icon shows the category.
 * `plainMeta` (full-history sheet, where day headers give the date): "Category · note", or just the category.
 */
export function ExpenseHistoryRow({ expense, onPress, first = true, last = true, shortDate = false, plainMeta = false, testID }: {
  expense: ExpenseRecord; onPress: () => void; first?: boolean; last?: boolean; shortDate?: boolean; plainMeta?: boolean; testID?: string;
}) {
  const { tokens, onShade } = useAppearance();
  const tint = (onShade ? categoryPaletteOnShade : categoryPalette)[expense.category];
  const { language, t } = useI18n();
  const category = t(`expense.category.${expense.category}`);
  const today = localDateISO();
  const relative = shortDate ? relativeDay(expense.expense_date, today) : null;
  const date = relative ? t(relative === 'today' ? 'wallet.today' : 'wallet.yesterday')
    : shortDate ? formatDayMonth(expense.expense_date, language, today) : formatExpenseDate(expense.expense_date, language);
  const amount = formatRinggit(Number(expense.amount));
  const note = expense.notes?.trim();

  return <Pressable testID={testID} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${t('expense.openDetail', { title: expense.title })}. ${[category, date, amount, note].filter(Boolean).join(', ')}`}
    style={({ pressed }) => [styles.row, { backgroundColor: tokens.cardBackground, borderColor: tokens.border },
      first && styles.first, last && styles.last, pressed && { backgroundColor: tokens.cardElevated }]}>
    {!first && <View style={[styles.separator, { backgroundColor: tokens.border }]} />}
    {/* Hex alpha 24 ≈ 14% of the category colour: a soft circle that reads in Light mode and on the dark shades. */}
    <View style={[styles.iconWrap, { backgroundColor: `${tint}24` }]}><Ionicons name={categoryIcons[expense.category]} size={20} color={tint} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" /></View>
    <View style={styles.content}>
      <Text style={[styles.title, { color: tokens.cardText }]} numberOfLines={1}>{expense.title}</Text>
      <Text style={[styles.meta, { color: tokens.cardMutedText }]} numberOfLines={plainMeta ? 2 : 1}>{plainMeta ? [category, note].filter(Boolean).join(' · ') : shortDate ? date : `${category} · ${date}`}</Text>
    </View>
    <FinanceNumber style={[styles.amount, { color: tokens.cardText }]}>{amount}</FinanceNumber>
  </Pressable>;
}

const styles = StyleSheet.create({
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: spacing.space3, paddingHorizontal: spacing.space4, paddingVertical: spacing.space3, borderLeftWidth: 1, borderRightWidth: 1 },
  first: { borderTopWidth: 1, borderTopLeftRadius: radius.radiusLg, borderTopRightRadius: radius.radiusLg },
  last: { borderBottomWidth: 1, borderBottomLeftRadius: radius.radiusLg, borderBottomRightRadius: radius.radiusLg },
  // Starts where the text starts: row padding + icon + gap.
  separator: { position: 'absolute', top: 0, right: 0, left: spacing.space4 + 40 + spacing.space3, height: StyleSheet.hairlineWidth },
  iconWrap: { width: 40, height: 40, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center' },
  content: { flex: 1, minWidth: 0, gap: 2 },
  title: { ...typography.body, fontWeight: '600' }, meta: { ...typography.label },
  amount: { ...typography.body, flexShrink: 0 },
});
