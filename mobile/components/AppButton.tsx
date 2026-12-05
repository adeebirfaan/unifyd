import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import type { StyleProp, TextStyle, ViewStyle } from 'react-native';
import { Text } from '@/components/AppText';

import { colors, radius, spacing, typography } from '@/constants/theme';
import type { AppearanceTokens } from '@/constants/theme';
import { useAppearance } from '@/providers/AppearanceProvider';

/**
 * Unifyd's one button. Every button is a pill, and its text takes the brand colour that stands out from
 * what is behind it (Phase 4 of the 2026-12 revamp):
 * - primary: the one main action on a screen; filled brand blue, white text.
 * - secondary: the second choice; brand outline and brand text, no fill.
 * - onColor: on a brand-gradient card; white fill, brand-blue text.
 * - text: a small extra action; brand text only, no pill drawn.
 * - danger: an action that removes something; red outline and red text.
 * - dangerFilled: the final "Delete" in a confirmation; filled red, white text.
 * `onPage` is for buttons on the page itself rather than on a dark card: in Light mode the page is light,
 * so outline and text buttons switch to the darker page accent there.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'onColor' | 'text' | 'danger' | 'dangerFilled';
type IconName = ComponentProps<typeof Ionicons>['name'];

export function buttonColors(variant: ButtonVariant, tokens: AppearanceTokens, onPage = false) {
  const accent = onPage ? tokens.pageAccent : tokens.brandCyan;
  const danger = onPage ? tokens.errorText : tokens.cardErrorText;
  switch (variant) {
    case 'primary': return { background: colors.brandBlue, border: colors.brandBlue, text: colors.white };
    case 'secondary': return { background: 'transparent', border: accent, text: accent };
    case 'onColor': return { background: colors.white, border: colors.white, text: colors.brandBlue };
    case 'text': return { background: 'transparent', border: 'transparent', text: accent };
    case 'danger': return { background: 'transparent', border: danger, text: danger };
    case 'dangerFilled': return { background: tokens.destructiveBackground, border: tokens.destructiveBackground, text: tokens.destructiveForeground };
  }
}

/** The pill's shape and colours, for the few buttons whose content is custom (they still look like AppButton). */
export function buttonStyle(variant: ButtonVariant, tokens: AppearanceTokens, onPage = false): ViewStyle {
  const c = buttonColors(variant, tokens, onPage);
  return { ...styles.base, ...(variant === 'text' ? styles.textBase : null), backgroundColor: c.background, borderColor: c.border };
}

export function AppButton({ label, onPress, variant = 'primary', onPage = false, icon, iconRight, loading = false, disabled = false, compact = false, testID, accessibilityLabel, accessibilityHint, style, labelStyle, children }: {
  label?: string; onPress: () => void; variant?: ButtonVariant; onPage?: boolean; icon?: IconName; iconRight?: IconName;
  loading?: boolean; disabled?: boolean; compact?: boolean; testID?: string; accessibilityLabel?: string; accessibilityHint?: string;
  style?: StyleProp<ViewStyle>; labelStyle?: StyleProp<TextStyle>; children?: ReactNode;
}) {
  const { tokens } = useAppearance();
  const c = buttonColors(variant, tokens, onPage);
  const off = disabled || loading;
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: off, busy: loading }} disabled={off} onPress={onPress}
      style={({ pressed }) => [buttonStyle(variant, tokens, onPage), compact && styles.compact, style, pressed && styles.pressed, disabled && !loading && styles.disabled]}>
      {loading ? <ActivityIndicator color={c.text} /> : <>
        {icon && <Ionicons name={icon} size={compact ? 18 : 20} color={c.text} />}
        {children ?? <Text style={[styles.label, compact && styles.compactLabel, { color: c.text }, labelStyle]}>{label}</Text>}
        {iconRight && <Ionicons name={iconRight} size={compact ? 18 : 20} color={c.text} />}
      </>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 52, borderRadius: radius.radiusFull, borderWidth: 1.5, paddingHorizontal: spacing.space6,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.space2,
  },
  textBase: { borderWidth: 0, minHeight: 44, paddingHorizontal: spacing.space3 },
  compact: { minHeight: 44, paddingHorizontal: spacing.space4 },
  label: { ...typography.body, fontWeight: '700', textAlign: 'center' },
  compactLabel: { fontSize: 15 },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.5 },
});
