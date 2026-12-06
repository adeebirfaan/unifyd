import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/AppText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, spacing, typography } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useAppearance } from '@/providers/AppearanceProvider';

const nativeDriver = Platform.OS !== 'web';
/** A short success line is readable in 2.5 s; a second line (a reminder notice) gets 4 s. */
export const TOAST_MS = 2500;
export const TOAST_DETAIL_MS = 4000;

export type ToastMessage = { id: number; text: string; detail?: string; detailLabel?: string };

/**
 * A brief success toast that slides down over the top of the screen, then leaves by itself. It never moves the
 * page content. Tapping it dismisses it at once. It is announced to screen readers. Under Reduce Motion it
 * appears and leaves without moving. Only for success: errors stay on the page until they are dealt with.
 * The one success notice across Finance (2026-12-06, owner request: every notice looks like "Budget saved.", a bit smaller):
 * Wallet (expense saved/updated/deleted, budget saved), Subscriptions, Split bills, and a split bill's detail.
 */
export function FinanceToast({ toast, onDone, testID = 'subscriptions-toast' }: { toast: ToastMessage | null; onDone: () => void; testID?: string }) {
  const { tokens } = useAppearance();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const [shown] = useState(() => new Animated.Value(0));
  const latestDone = useRef(onDone);
  useEffect(() => { latestDone.current = onDone; });

  useEffect(() => {
    if (!toast) return;
    AccessibilityInfo.announceForAccessibility(toast.detailLabel ? `${toast.text} ${toast.detailLabel}` : toast.text);
    const move = (toValue: number, duration: number) => reduceMotion
      ? Animated.timing(shown, { toValue, duration: 0, useNativeDriver: nativeDriver })
      : Animated.timing(shown, { toValue, duration, easing: toValue ? Easing.out(Easing.back(1.4)) : Easing.in(Easing.cubic), useNativeDriver: nativeDriver });
    shown.setValue(0);
    const enter = move(1, 260);
    enter.start();
    let exit: Animated.CompositeAnimation | null = null;
    const timer = setTimeout(() => {
      exit = move(0, 200);
      exit.start(({ finished }) => { if (finished) latestDone.current(); });
    }, toast.detail ? TOAST_DETAIL_MS : TOAST_MS);
    return () => { clearTimeout(timer); enter.stop(); exit?.stop(); };
  }, [toast, shown, reduceMotion]);

  if (!toast) return null;
  const translateY = reduceMotion ? 0 : shown.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] });
  return <View pointerEvents="box-none" style={[styles.layer, { top: insets.top + spacing.space2 }]}>
    <Animated.View style={{ opacity: shown, transform: [{ translateY }] }}>
      <Pressable testID={testID} accessibilityRole="button" accessibilityLiveRegion="polite"
        accessibilityLabel={toast.detailLabel ? `${toast.text} ${toast.detailLabel}` : toast.text} onPress={onDone}
        style={[styles.toast, { backgroundColor: tokens.raisedBackground, borderColor: tokens.border, shadowOpacity: tokens.raisedShadowOpacity }]}>
        {/* Fixed green with dark ink (≈ 8:1); the toast is dark in both themes. */}
        <View style={[styles.badge, { backgroundColor: tokens.successText }]}><Ionicons name="checkmark" size={15} color={tokens.actionInk} /></View>
        <View style={styles.copy}>
          <Text style={[styles.text, { color: tokens.cardText }]} numberOfLines={2}>{toast.text}</Text>
          {toast.detail && <Text style={[styles.detail, { color: tokens.cardMutedText }]} numberOfLines={2}>{toast.detail}</Text>}
        </View>
      </Pressable>
    </Animated.View>
  </View>;
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', left: spacing.space4, right: spacing.space4, alignItems: 'center', zIndex: 10 },
  toast: {
    minHeight: 44, maxWidth: 480, flexDirection: 'row', alignItems: 'center', gap: spacing.space2, borderWidth: 1, borderRadius: radius.radiusFull,
    paddingLeft: 6, paddingRight: spacing.space4, paddingVertical: 6,
    shadowColor: colors.black, shadowOpacity: 0.35, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 8,
  },
  badge: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  copy: { flexShrink: 1, gap: 2 },
  text: { ...typography.body, fontSize: 15, lineHeight: 20, fontWeight: '600' },
  detail: { ...typography.label, fontSize: 12, lineHeight: 16, fontWeight: '500' },
});
