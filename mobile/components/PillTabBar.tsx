import type { BottomTabBarProps, BottomTabNavigationOptions } from 'expo-router/tabs';
import { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View } from 'react-native';
import type { ViewStyle } from 'react-native';
import { Text } from '@/components/AppText';

import { QuickActionsButton } from '@/components/QuickActions';
import { radius, spacing } from '@/constants/theme';
import { useAppearance } from '@/providers/AppearanceProvider';

/** Pill height; the whole bar adds the top padding and the bottom safe area (see `pillBarHeight`). */
const PILL_HEIGHT = 62;
const TOP_PAD = spacing.space2;
const useNativeDriver = Platform.OS !== 'web';
const webFrost = Platform.select({ web: { backdropFilter: 'blur(16px) saturate(135%)' } as ViewStyle });
// The routes that live in the tab navigator but have no tab: the old centre slot and Profile (opened from the avatar).
const HIDDEN = new Set(['quick', 'profile']);

export function pillBarHeight(bottomInset: number) {
  return TOP_PAD + PILL_HEIGHT + Math.max(bottomInset, spacing.space3);
}

/**
 * A floating pill with an icon and a word for each tab (first-time and older users read the word, not the
 * icon), and the round + beside it on the right. The page extends under both controls.
 */
export function PillTabBar({ state, descriptors, emitter, navigateToTab, insets, quickOpen, progress, reduceMotion, onQuickPress }: BottomTabBarProps & {
  quickOpen: boolean; progress: Animated.Value; reduceMotion: boolean; onQuickPress: () => void;
}) {
  const { tokens } = useAppearance();
  const routes = state.routes.filter((route) => !HIDDEN.has(route.name));
  const selected = routes.findIndex((route) => route.key === state.routes[state.index]?.key);
  const [rowWidth, setRowWidth] = useState(0);
  const [position] = useState(() => new Animated.Value(Math.max(0, selected)));
  const tabWidth = rowWidth / routes.length;
  const translateX = useMemo(() => Animated.multiply(position, tabWidth), [position, tabWidth]);

  useEffect(() => {
    if (selected < 0) return;
    if (reduceMotion) {
      position.setValue(selected);
      return;
    }
    const slide = Animated.timing(position, {
      toValue: selected, duration: 230, easing: Easing.out(Easing.cubic), useNativeDriver, isInteraction: false,
    });
    slide.start();
    return () => slide.stop();
  }, [position, reduceMotion, selected]);

  return (
    <View pointerEvents="box-none" style={[styles.bar, { paddingBottom: Math.max(insets.bottom, spacing.space3) }]}>
      <View role="tablist" style={[styles.pill, webFrost, { backgroundColor: tokens.navigationBackground, borderColor: tokens.navigationBorder, shadowColor: tokens.navigationInactive }]}>
        <View style={styles.tabRow} onLayout={(event) => setRowWidth(event.nativeEvent.layout.width)}>
          {selected >= 0 && tabWidth > 0 && <Animated.View pointerEvents="none" testID="navigation-selection" style={[styles.selection, {
            width: tabWidth, backgroundColor: tokens.navigationHighlight, transform: [{ translateX }],
          }]} />}
          {routes.map((route, index) => {
            const { options } = descriptors[route.key];
            const focused = selected === index;
            const onPress = () => {
              const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!focused && !event.defaultPrevented) navigateToTab(route.key);
            };
            return <PillTab key={route.key} label={options.title ?? route.name} accessibilityLabel={options.tabBarAccessibilityLabel} focused={focused} icon={options.tabBarIcon} reduceMotion={reduceMotion} onPress={onPress} />;
          })}
        </View>
      </View>
      <QuickActionsButton open={quickOpen} progress={progress} onPress={onQuickPress} />
    </View>
  );
}

/** A light hover or press tint leaves the moving selection visually distinct. */
function PillTab({ label, accessibilityLabel, focused, icon, reduceMotion, onPress }: {
  label: string; accessibilityLabel?: string; focused: boolean; icon: BottomTabNavigationOptions['tabBarIcon']; reduceMotion: boolean; onPress: () => void;
}) {
  const { tokens } = useAppearance();
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [hasFocus, setHasFocus] = useState(false);
  const [feedback] = useState(() => new Animated.Value(0));
  const feedbackLevel = focused ? 0 : pressed ? 0.65 : hovered ? 0.4 : 0;
  const color = focused ? tokens.navigationActiveText : tokens.navigationInactive;

  useEffect(() => {
    if (reduceMotion) {
      feedback.setValue(feedbackLevel);
      return;
    }
    const fade = Animated.timing(feedback, { toValue: feedbackLevel, duration: 120, useNativeDriver, isInteraction: false });
    fade.start();
    return () => fade.stop();
  }, [feedback, feedbackLevel, reduceMotion]);

  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: focused }} aria-selected={focused} accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress} onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)}
      onPressIn={() => setPressed(true)} onPressOut={() => setPressed(false)}
      onFocus={() => setHasFocus(true)} onBlur={() => setHasFocus(false)}
      style={[styles.tab, { borderColor: hasFocus ? tokens.navigationFocusRing : 'transparent' }]}>
      <Animated.View pointerEvents="none" testID="navigation-feedback" style={[styles.feedback, { backgroundColor: tokens.navigationHighlight, opacity: feedback }]} />
      {icon?.({ focused, color, size: 23 })}
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={[styles.label, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.space3, paddingHorizontal: spacing.space4, paddingTop: TOP_PAD },
  pill: {
    flex: 1, height: PILL_HEIGHT, borderRadius: radius.radiusFull, borderWidth: 1, padding: spacing.space1,
    shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.16, shadowRadius: 8, elevation: 3,
  },
  tabRow: { flex: 1, flexDirection: 'row' },
  selection: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: radius.radiusFull },
  feedback: { ...StyleSheet.absoluteFill, borderRadius: radius.radiusFull },
  tab: { flex: 1, minWidth: 0, borderRadius: radius.radiusFull, borderWidth: 2, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 2 },
  label: { fontSize: 11, fontWeight: '600', lineHeight: 14 },
});
