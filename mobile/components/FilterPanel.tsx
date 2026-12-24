import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/AppText';

import { colors, radius, spacing, typography } from '@/constants/theme';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

export type FilterOption = {
  id: string; label: string; selected: boolean; onPress: () => void;
  /** An optional icon in its own colour, such as an expense category's. */
  icon?: { name: ComponentProps<typeof Ionicons>['name']; color: string };
};
export type FilterGroup = { label: string; options: readonly FilterOption[] };

/**
 * The filter panel shared by All tasks, All expenses and Journal (2026-12-23; replaced the sideways chips): it rises from the
 * bottom of the sheet, with one choice per group. The caller holds the draft, so nothing applies until the main button;
 * tapping outside or the close button drops it. It sits inside the sheet instead of in a second Modal, which iOS does
 * not stack reliably. Test IDs start with `idPrefix`.
 */
export function FilterPanel({ idPrefix, groups, applyLabel, onClear, onApply, onClose, bottom }: {
  idPrefix: string; groups: readonly FilterGroup[]; applyLabel: string; onClear: () => void; onApply: () => void; onClose: () => void; bottom: number;
}) {
  const { tokens } = useAppearance();
  const { t } = useI18n();
  return <View style={styles.root}>
    <Pressable testID={`${idPrefix}-filter-backdrop`} style={[StyleSheet.absoluteFill, { backgroundColor: tokens.modalScrim }]} accessibilityLabel={t('studies.filterClose')} onPress={onClose} />
    <View testID={`${idPrefix}-filter-panel`} accessibilityViewIsModal style={[styles.panel, { backgroundColor: tokens.cardBackground, borderColor: tokens.border, paddingBottom: Math.max(bottom, spacing.space4) }]}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={[styles.title, { color: tokens.cardText }]}>{t('studies.filterTitle')}</Text>
        <Pressable testID={`${idPrefix}-filter-close`} accessibilityRole="button" accessibilityLabel={t('studies.filterClose')} onPress={onClose} style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
          <Ionicons name="close" size={22} color={tokens.cardText} />
        </Pressable>
      </View>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.groups}>
        {groups.map((group) => <View key={group.label} role="radiogroup" accessibilityLabel={group.label}>
          <Text style={[styles.label, { color: tokens.cardMutedText }]}>{group.label}</Text>
          {group.options.map(({ id, label, selected, onPress, icon }) => <Pressable key={id} testID={`${idPrefix}-${id}`}
            accessibilityRole="radio" aria-checked={selected} accessibilityState={{ selected }} accessibilityLabel={label} onPress={onPress}
            style={({ pressed }) => [styles.option, { backgroundColor: selected ? `${tokens.brandBlue}1A` : 'transparent' }, pressed && styles.pressed]}>
            {icon && <Ionicons name={icon.name} size={20} color={icon.color} />}
            <Text numberOfLines={2} style={[styles.optionText, { color: tokens.cardText, fontWeight: selected ? '600' : '400' }]}>{label}</Text>
            {selected && <Ionicons name="checkmark" size={20} color={tokens.brandCyan} />}
          </Pressable>)}
        </View>)}
      </ScrollView>
      <View style={styles.actions}>
        <Pressable testID={`${idPrefix}-filter-reset`} accessibilityRole="button" onPress={onClear}
          style={({ pressed }) => [styles.button, { borderColor: tokens.border, backgroundColor: tokens.cardElevated }, pressed && styles.pressed]}>
          <Text style={[styles.buttonText, { color: tokens.cardText }]}>{t('studies.filterClear')}</Text>
        </Pressable>
        <Pressable testID={`${idPrefix}-filter-apply`} accessibilityRole="button" onPress={onApply}
          style={({ pressed }) => [styles.button, styles.apply, { borderColor: tokens.brandBlue, backgroundColor: tokens.brandBlue }, pressed && styles.pressed]}>
          <Text style={[styles.buttonText, { color: colors.white }]}>{applyLabel}</Text>
        </Pressable>
      </View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end' },
  panel: { maxHeight: '85%', borderTopWidth: 1, borderTopLeftRadius: radius.radiusLg, borderTopRightRadius: radius.radiusLg, paddingHorizontal: spacing.space5, paddingTop: spacing.space3, gap: spacing.space3 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { ...typography.sectionTitle },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -spacing.space3 },
  scroll: { flexGrow: 0, flexShrink: 1 }, groups: { gap: spacing.space4 },
  label: { ...typography.label, fontWeight: '700', paddingBottom: spacing.space1 },
  option: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.space2, borderRadius: radius.radiusSm, paddingHorizontal: spacing.space3, paddingVertical: spacing.space2 },
  optionText: { ...typography.body, flex: 1, minWidth: 0 },
  actions: { flexDirection: 'row', gap: spacing.space3 },
  button: { minHeight: 48, borderWidth: 1, borderRadius: radius.radiusFull, paddingHorizontal: spacing.space5, alignItems: 'center', justifyContent: 'center' },
  apply: { flex: 1 }, buttonText: { ...typography.body, fontWeight: '600' },
  pressed: { opacity: 0.75 },
});
