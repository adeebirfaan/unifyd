import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/AppText';

import { colors, radius, spacing, typography } from '@/constants/theme';
import { useAppearance } from '@/providers/AppearanceProvider';

type IconName = ComponentProps<typeof Ionicons>['name'];
/**
 * `badge` is a small Unifyd-blue mark on the circle's corner (Finance, 2026-12-22): a short count, or a dot when empty.
 * It is decoration only, so say the same thing in `hint`.
 */
export type IconQuickAction = { key: string; icon: IconName; label: string; a11y: string; hint?: string; onPress: () => void; primary?: boolean; badge?: string };

const COLUMNS = 4;
const LABEL_SIZE = typography.label.fontSize;
const MIN_LABEL_SIZE = 10; // reached only on 320 pt phones
// A Geist SemiBold label's average glyph is about 0.58 of its size (2026-12-06; was 0.53 for the system font); slightly over-estimated so a word never breaks.
const GLYPH = 0.58;

/** One label size for the whole grid: the largest (up to 13 pt) at which its longest word fits a tile. */
export function quickLabelSize(gridWidth: number, labels: readonly string[], columns = COLUMNS): number {
  if (!gridWidth) return LABEL_SIZE;
  const room = (gridWidth - spacing.space2 * (columns - 1)) / columns + spacing.space1 * 2;
  const longest = Math.max(1, ...labels.flatMap((label) => label.split(/\s+/).map((word) => word.length)));
  return Math.max(MIN_LABEL_SIZE, Math.min(LABEL_SIZE, Math.floor((room / (longest * GLYPH)) * 2) / 2));
}

/**
 * A grid of compact icon shortcuts (round icon over a short label), shared by Wallet and Studies.
 * The primary action is filled Unifyd blue; the rest use the dark card surface with a cyan icon.
 * Four equal columns: more actions continue on the next row in order, and a short last row stays left-aligned
 * with the same tile width (empty spacers fill it), so a single extra tile is never stretched. Four fit a 320 pt
 * phone. `columns` (default 4) lets a screen balance its rows instead (Studies uses 3, so its five shortcuts read 3 + 2). Labels wrap between words onto two lines; every label shares one size, reduced (to no less than 10 pt, on 320 pt phones only)
 * only when the longest word ("Subscriptions") would otherwise break inside a narrow tile.
 */
export function IconQuickActions({ actions, testIDPrefix, columns = COLUMNS }: { actions: IconQuickAction[]; testIDPrefix: string; columns?: number }) {
  const { tokens } = useAppearance();
  const [width, setWidth] = useState(0);
  const size = quickLabelSize(width, actions.map((action) => action.label), columns);
  // Each label may use half of each 8 pt gap; set as a width because a negative margin does not widen it on the web.
  const labelWidth = width ? (width - spacing.space2 * (columns - 1)) / columns + spacing.space2 : undefined;
  const rows: IconQuickAction[][] = [];
  for (let index = 0; index < actions.length; index += columns) rows.push(actions.slice(index, index + columns));
  return <View style={styles.grid} onLayout={(event) => setWidth(Math.round(event.nativeEvent.layout.width))}>{rows.map((row, rowIndex) => <View key={rowIndex} style={styles.row}>
    {row.map((action) => <Pressable key={action.key} testID={`${testIDPrefix}-${action.key}`} accessibilityRole="button" accessibilityLabel={action.a11y} accessibilityHint={action.hint} onPress={action.onPress}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
      <View style={[styles.icon, action.primary
        ? { backgroundColor: tokens.brandBlue }
        : { backgroundColor: tokens.cardBackground, borderColor: tokens.border, borderWidth: 1 }]}>
        <Ionicons name={action.icon} size={action.primary ? 26 : 22} color={action.primary ? colors.white : tokens.brandCyan} />
        {action.badge !== undefined && <View testID={`${testIDPrefix}-${action.key}-badge`} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
          style={[action.badge ? styles.badge : styles.dot, { backgroundColor: tokens.brandBlue, borderColor: tokens.screenBackground }]}>
          {!!action.badge && <Text style={styles.badgeText}>{action.badge}</Text>}
        </View>}
      </View>
      <Text style={[styles.label, { color: tokens.screenText, fontSize: size, lineHeight: size + 3, width: labelWidth, maxWidth: labelWidth }, action.primary && styles.primaryLabel]} numberOfLines={2}>{action.label}</Text>
    </Pressable>)}
    {Array.from({ length: columns - row.length }, (_, index) => <View key={`spacer-${index}`} style={styles.tile} />)}
  </View>)}</View>;
}

const styles = StyleSheet.create({
  grid: { gap: spacing.space3 },
  row: { flexDirection: 'row', gap: spacing.space2 },
  tile: { flex: 1, minHeight: 72, alignItems: 'center', gap: spacing.space2, paddingTop: spacing.space1 },
  pressed: { opacity: 0.75 },
  icon: { width: 52, height: 52, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center' },
  label: { ...typography.label, textAlign: 'center', letterSpacing: -0.2, flexShrink: 0 }, primaryLabel: { fontWeight: '700' },
  badge: { position: 'absolute', top: -4, right: -6, minWidth: 22, height: 22, borderRadius: radius.radiusFull, borderWidth: 2, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 0, right: 0, width: 14, height: 14, borderRadius: radius.radiusFull, borderWidth: 2 },
  badgeText: { color: colors.white, fontSize: 11, lineHeight: 14, fontWeight: '700' },
});
