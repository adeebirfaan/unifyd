import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import type { ImageSourcePropType } from 'react-native';
import { Text } from '@/components/AppText';

import { profileAccents, radius, spacing, typography } from '@/constants/theme';
import { useAppearance } from '@/providers/AppearanceProvider';

type IconName = ComponentProps<typeof Ionicons>['name'];

/**
 * Get help sections and Wellbeing's Check in, folded like a dropdown (owner, 2026-12-22): one white card whose heading row (coloured icon tile as in
 * Settings and Edit profile, title, optional one-line hint, chevron) opens and closes its rows. Several can be open at once.
 * `defaultOpen` starts it open; `alwaysOpen` drops the toggle, so an error is never hidden in a folded section.
 * `open` with `onToggle` lets the screen hold the state (Check in opens itself when a link leads to it).
 * `art` shows a small Poof (5:4 artwork, unchanged) in place of the icon tile; the title says the same, so it is decoration.
 * `accent` is one of `profileAccents`; the section's own row icons use the same hue, so each card reads as one colour.
 */
export function HelpSection({ icon, accent = profileAccents.university, art, title, hint, testID, defaultOpen = false, alwaysOpen = false, open: heldOpen, onToggle, children }: {
  icon?: IconName; accent?: string; art?: ImageSourcePropType; title: string; hint?: string; testID: string; defaultOpen?: boolean; alwaysOpen?: boolean;
  open?: boolean; onToggle?: () => void; children: ReactNode;
}) {
  const { tokens } = useAppearance();
  const [ownOpen, setOwnOpen] = useState(defaultOpen);
  const expanded = (heldOpen ?? ownOpen) || alwaysOpen;
  return <View testID={testID} style={[styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
    <Pressable testID={`${testID}-toggle`} accessibilityRole="button" accessibilityLabel={hint ? `${title}. ${hint}` : title} disabled={alwaysOpen}
      accessibilityState={{ expanded, disabled: alwaysOpen }} aria-expanded={expanded} onPress={onToggle ?? (() => setOwnOpen((value) => !value))} style={({ pressed }) => [styles.head, pressed && styles.pressed]}>
      {art ? <Image source={art} fadeDuration={0} resizeMode="contain" style={styles.art} accessible={false} accessibilityIgnoresInvertColors />
        : icon && <View style={[styles.tile, { backgroundColor: `${accent}1A` }]}><Ionicons name={icon} size={19} color={accent} /></View>}
      <View style={styles.flex}>
        <Text style={[styles.title, { color: tokens.cardText }]}>{title}</Text>
        {hint && <Text style={[styles.hint, { color: tokens.cardMutedText }]}>{hint}</Text>}
      </View>
      {!alwaysOpen && <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={tokens.cardMutedText} />}
    </Pressable>
    {expanded && <View><HelpSeparator />{children}</View>}
  </View>;
}

/**
 * A 56 pt row in a HelpSection card: label (and an optional small line), with one icon on the right: a chevron, or with
 * `call` the same round call icon as My people. `icon` adds a leading icon. `first` drops the top hairline.
 */
export function HelpRow({ icon, accent, call = false, label, detail, onPress, accessibilityLabel, testID, first, role = 'link' }: {
  icon?: IconName; accent: string; call?: boolean; label: string; detail?: string; onPress: () => void; accessibilityLabel: string; testID?: string; first?: boolean; role?: 'link' | 'button';
}) {
  const { tokens } = useAppearance();
  return <Pressable testID={testID} accessibilityRole={role} accessibilityLabel={accessibilityLabel} onPress={onPress}
    style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
    {!first && <HelpSeparator />}
    {icon && <Ionicons name={icon} size={20} color={accent} />}
    <View style={styles.flex}>
      <Text style={[styles.label, { color: tokens.cardText }]}>{label}</Text>
      {detail && <Text style={[styles.hint, { color: tokens.cardMutedText }]}>{detail}</Text>}
    </View>
    {call ? <View style={[styles.call, { backgroundColor: `${accent}1A` }]}><Ionicons name="call" size={18} color={accent} /></View>
      : <Ionicons name="chevron-forward" size={18} color={tokens.cardMutedText} />}
  </Pressable>;
}

/** The hairline between rows of a HelpSection card (place it first inside the row). */
export function HelpSeparator() {
  const { tokens } = useAppearance();
  return <View style={[styles.separator, { backgroundColor: tokens.border }]} />;
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.space3, minHeight: 64, paddingVertical: spacing.space3 },
  tile: { width: 36, height: 36, borderRadius: radius.radiusSm, alignItems: 'center', justifyContent: 'center' },
  art: { width: 50, height: 40 },
  flex: { flex: 1, minWidth: 0, gap: 1 },
  title: { ...typography.body, fontWeight: '700' },
  hint: { ...typography.label, lineHeight: 18 },
  card: { borderWidth: 1, borderRadius: radius.radiusLg, paddingHorizontal: spacing.space4, marginBottom: spacing.space3, overflow: 'hidden' },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: spacing.space3, paddingVertical: spacing.space2 },
  separator: { position: 'absolute', top: 0, left: 0, right: 0, height: StyleSheet.hairlineWidth },
  label: { ...typography.body, fontWeight: '600' },
  call: { width: 40, height: 40, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
});
