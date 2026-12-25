import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet } from 'react-native';

import { Text } from '@/components/AppText';
import { colors, spacing, typography } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/**
 * A quiet row at the foot of a module deck's first card (Finance, Studies) naming the cards behind it, with a chevron that nudges
 * right a few times when it appears (still under Reduce Motion). Always shown while other cards exist (owner decision
 * 2026-12-06). Tapping it brings the next card forward.
 */
export function DeckSwipeHint({ label, play, onPress, testID }: { label: string; play: boolean; onPress: () => void; testID: string }) {
  const reduceMotion = useReducedMotion();
  const [nudge] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!play || reduceMotion) return;
    const step = Animated.sequence([
      Animated.timing(nudge, { toValue: 1, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(nudge, { toValue: 0, duration: 260, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      Animated.delay(500),
    ]);
    const animation = Animated.loop(step, { iterations: 3 });
    animation.start();
    return () => { animation.stop(); nudge.setValue(0); };
  }, [play, reduceMotion, nudge]);
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4}
    style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={styles.text}>{label}</Text>
    <Animated.View style={{ transform: [{ translateX: nudge.interpolate({ inputRange: [0, 1], outputRange: [0, 6] }) }] }}>
      <Ionicons name="chevron-forward" size={16} color={colors.white} />
    </Animated.View>
  </Pressable>;
}

const styles = StyleSheet.create({
  row: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.space1, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.25)', marginTop: spacing.space1 },
  text: { ...typography.label, fontWeight: '600', color: colors.white, flexShrink: 1 },
  pressed: { opacity: 0.75 },
});
