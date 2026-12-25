import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { Text } from '@/components/AppText';

import { radius, spacing, typography } from '@/constants/theme';
import { useAppearance } from '@/providers/AppearanceProvider';

/** The one full-width "See all N …" button under a short list, shared by Finance's Recent expenses, Studies' Priority tasks and Subscriptions so they stay the same. */
export function SeeAllButton({ testID, label, hint, onPress, style }: { testID: string; label: string; hint: string; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  const { tokens } = useAppearance();
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} onPress={onPress}
    style={({ pressed }) => [styles.button, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }, style, pressed && styles.pressed]}>
    <Text style={[styles.text, { color: tokens.pageAccent }]}>{label}</Text>
    <Ionicons name="chevron-forward" size={16} color={tokens.pageAccent} />
  </Pressable>;
}

const styles = StyleSheet.create({
  button: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.space1, borderWidth: 1, borderRadius: radius.radiusLg },
  text: { ...typography.body, fontWeight: '700' },
  pressed: { opacity: 0.7 },
});
