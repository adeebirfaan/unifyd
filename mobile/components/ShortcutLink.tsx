import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/AppText';

import { spacing, typography } from '@/constants/theme';
import { useAppearance } from '@/providers/AppearanceProvider';

/**
 * A quiet text link under a module's four round shortcuts, for the one extra tool that does not fit the row
 * (Subscriptions on Finance, Reminders on Studies). Every module keeps exactly four round shortcuts (2026-12-06).
 */
export function ShortcutLink({ icon, label, hint, onPress, testID }: {
  icon: ComponentProps<typeof Ionicons>['name']; label: string; hint?: string; onPress: () => void; testID: string;
}) {
  const { tokens } = useAppearance();
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} onPress={onPress} hitSlop={4}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <Ionicons name={icon} size={18} color={tokens.pageAccent} />
      <Text style={[styles.label, { color: tokens.pageAccent }]}>{label}</Text>
      <Ionicons name="chevron-forward" size={16} color={tokens.pageAccent} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { alignSelf: 'center', minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.space2, paddingHorizontal: spacing.space3 },
  label: { ...typography.body, fontSize: 15, fontWeight: '600' },
  pressed: { opacity: 0.7 },
});
