import type { BottomTabBarProps, BottomTabNavigationOptions } from 'expo-router/tabs';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { Animated } from 'react-native';
import { Text } from '@/components/AppText';

import { QuickActionsButton } from '@/components/QuickActions';
import { radius, spacing } from '@/constants/theme';
import { useAppearance } from '@/providers/AppearanceProvider';

/** Pill height; the whole bar adds the top padding and the bottom safe area (see `pillBarHeight`). */
export const PILL_HEIGHT = 64;
const TOP_PAD = spacing.space2;
// The routes that live in the tab navigator but have no tab: the old centre slot and Profile (opened from the avatar).
const HIDDEN = new Set(['quick', 'profile']);

export function pillBarHeight(bottomInset: number) {
  return TOP_PAD + PILL_HEIGHT + Math.max(bottomInset, spacing.space3);
}

/**
 * A floating pill with an icon and a word for each tab (first-time and older users read the word, not the
 * icon), and the round + beside it on the right. The bar sits on the page colour, so it reads as floating;
 * the pill itself stays dark in Light mode, like every other navigation surface.
 */
export function PillTabBar({ state, descriptors, emitter, navigateToTab, insets, quickOpen, progress, onQuickPress }: BottomTabBarProps & {
  quickOpen: boolean; progress: Animated.Value; onQuickPress: () => void;
}) {
  const { tokens } = useAppearance();
  const routes = state.routes.filter((route) => !HIDDEN.has(route.name));
  return (
    <View style={[styles.bar, { backgroundColor: tokens.screenBackground, paddingBottom: Math.max(insets.bottom, spacing.space3) }]}>
      <View role="tablist" style={[styles.pill, { backgroundColor: tokens.navigationBackground, borderColor: tokens.border }]}>
        {routes.map((route) => {
          const { options } = descriptors[route.key];
          const focused = state.routes[state.index]?.key === route.key;
          const onPress = () => {
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigateToTab(route.key);
          };
          return <PillTab key={route.key} label={options.title ?? route.name} accessibilityLabel={options.tabBarAccessibilityLabel} focused={focused} icon={options.tabBarIcon} onPress={onPress} />;
        })}
      </View>
      <QuickActionsButton open={quickOpen} progress={progress} onPress={onQuickPress} />
    </View>
  );
}

/** One tab. The icon and its word turn brand blue together when selected, pressed, or hovered (web). */
function PillTab({ label, accessibilityLabel, focused, icon, onPress }: {
  label: string; accessibilityLabel?: string; focused: boolean; icon: BottomTabNavigationOptions['tabBarIcon']; onPress: () => void;
}) {
  const { tokens } = useAppearance();
  const [hovered, setHovered] = useState(false);
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: focused }} aria-selected={focused} accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress} onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)}
      style={[styles.tab, focused && { backgroundColor: tokens.cardElevated }]}>
      {({ pressed }) => {
        const color = focused || pressed || hovered ? tokens.brandCyan : tokens.mutedText;
        return <>
          {icon?.({ focused, color, size: 22 })}
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={[styles.label, { color }]}>{label}</Text>
        </>;
      }}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.space3, paddingHorizontal: spacing.space4, paddingTop: TOP_PAD },
  pill: { flex: 1, height: PILL_HEIGHT, borderRadius: radius.radiusFull, borderWidth: 1, flexDirection: 'row', alignItems: 'stretch', padding: spacing.space1 },
  tab: { flex: 1, minWidth: 0, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: spacing.space1 },
  label: { fontSize: 11, fontWeight: '600', lineHeight: 14 },
});
