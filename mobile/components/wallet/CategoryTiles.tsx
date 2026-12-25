import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/AppText';
import { categoryIcons } from '@/components/wallet/ExpenseHistoryRow';
import { categoryPalette, colors, spacing, typography } from '@/constants/theme';
import { EXPENSE_CATEGORIES } from '@/lib/expenseForm';
import type { ExpenseCategory } from '@/lib/expenseForm';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

/**
 * The five expense categories as one-tap round tiles (2026-12-06), used by Add/Edit expense and the receipt Review.
 * A radio group: each tile's accessible name is the full category ("Academic Materials"); the visible word is short.
 * Each icon has its category's colour in a soft circle, as on the expense rows (2026-12-25).
 * The chosen tile turns blue with a checkmark, so the choice never relies on colour alone.
 */
export function CategoryTiles({ value, onSelect, error = false, testID }: { value: ExpenseCategory | null; onSelect: (category: ExpenseCategory) => void; error?: boolean; testID?: string }) {
  const { tokens } = useAppearance();
  const { t } = useI18n();
  return <View testID={testID} role="radiogroup" accessibilityLabel={t('expense.category')} style={styles.tiles}>
    {EXPENSE_CATEGORIES.map((id) => {
      const selected = value === id;
      return <Pressable key={id} accessibilityRole="radio" accessibilityLabel={t(`expense.category.${id}`)} aria-checked={selected} onPress={() => onSelect(id)}
        style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
        <View style={[styles.icon, { backgroundColor: selected ? tokens.brandBlue : `${categoryPalette[id]}24`, borderColor: selected ? tokens.brandBlue : error ? tokens.cardErrorText : 'transparent' }]}>
          <Ionicons name={selected ? 'checkmark' : categoryIcons[id]} size={22} color={selected ? colors.white : categoryPalette[id]} />
        </View>
        <Text style={[styles.text, { color: selected ? tokens.pageAccent : tokens.cardText }]} numberOfLines={1}>{t(`expense.categoryShort.${id}`)}</Text>
      </Pressable>;
    })}
  </View>;
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.space1 },
  tile: { flex: 1, minWidth: 0, alignItems: 'center', gap: spacing.space1, paddingVertical: spacing.space1 },
  icon: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  text: { ...typography.label, fontSize: 12, fontWeight: '600', textAlign: 'center' },
  pressed: { opacity: 0.6 },
});
