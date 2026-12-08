import { StatusBar } from 'expo-status-bar';
import type { PropsWithChildren } from 'react';
import { useEffect, useState } from 'react';
import { Animated, Easing, Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/AppText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, spacing, typography } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

const nativeDriver = Platform.OS !== 'web';
/** The mark is 377×360. */
const MARK_HEIGHT = 64;

/** Soft white circles drifting slowly in the blue area: size, position, how far and how slowly each drifts. */
const BUBBLES = [
  { size: 240, top: -80, left: -90, dx: 16, dy: 12, ms: 7000 },
  { size: 170, top: 90, right: -60, dx: -14, dy: 16, ms: 8500 },
  { size: 110, top: 260, left: 30, dx: 12, dy: -14, ms: 6200 },
] as const;

/**
 * Sign in, Create account and Check your email (refined 2026-12-08, owner request: a blue background, some motion,
 * better-sized logo and wordmark). The top is the solid Unifyd blue of the splash screen and the tab bands, with slowly
 * drifting soft circles, the white mark on its own (no tile, owner request), the "unifyd" wordmark and a tagline. The form sits on the
 * light page, which starts with rounded top corners over the blue (as on the tab pages) and slides up on open. The
 * owner asked for blue here, so the brand colour frames the page as the tab bands do; the form itself stays neutral.
 * Under Reduce Motion nothing drifts or slides.
 */
export function AuthScaffold({ title, subtitle, children }: PropsWithChildren<{ title: string; subtitle: string }>) {
  const insets = useSafeAreaInsets();
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const reduceMotion = useReducedMotion();
  const [enter] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduceMotion) { enter.setValue(1); return; }
    const animation = Animated.timing(enter, { toValue: 1, duration: 520, easing: Easing.out(Easing.cubic), useNativeDriver: nativeDriver });
    animation.start();
    return () => animation.stop();
  }, [enter, reduceMotion]);

  const brandStyle = { opacity: enter, transform: [{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }] };
  const sheetStyle = { opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }] };

  return (
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StatusBar style="light" />
      <ScrollView style={styles.fill} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View testID="auth-hero" style={[styles.hero, { paddingTop: insets.top + spacing.space8 }]}>
          {BUBBLES.map((bubble, index) => <Bubble key={index} {...bubble} still={reduceMotion} />)}
          <Animated.View style={[styles.brand, brandStyle]}>
            <Image source={require('../../assets/brand/unifyd-logo-mark.png')} style={styles.mark} resizeMode="contain" accessibilityLabel="Unifyd logo" />
            <Text style={styles.wordmark}>unifyd</Text>
            <Text style={styles.tagline}>{t('auth.tagline')}</Text>
          </Animated.View>
        </View>

        <Animated.View style={[styles.sheet, { backgroundColor: tokens.screenBackground, paddingBottom: insets.bottom + spacing.space8 }, sheetStyle]}>
          <View style={styles.inner}>
            <Text accessibilityRole="header" style={[styles.title, { color: tokens.screenText }]}>{title}</Text>
            <Text style={[styles.subtitle, { color: tokens.mutedText }]}>{subtitle}</Text>
            <View style={styles.body}>{children}</View>
          </View>
        </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** One soft circle that drifts back and forth for ever (still under Reduce Motion). */
function Bubble({ size, top, left, right, dx, dy, ms, still }: { size: number; top: number; left?: number; right?: number; dx: number; dy: number; ms: number; still: boolean }) {
  const [drift] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (still) { drift.setValue(0); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(drift, { toValue: 1, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: nativeDriver }),
      Animated.timing(drift, { toValue: 0, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: nativeDriver }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [drift, ms, still]);
  const transform = [
    { translateX: drift.interpolate({ inputRange: [0, 1], outputRange: [0, dx] }) },
    { translateY: drift.interpolate({ inputRange: [0, 1], outputRange: [0, dy] }) },
  ];
  return <Animated.View pointerEvents="none" style={[styles.bubble, { width: size, height: size, top, left, right, transform }]} />;
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.brandBlue },
  content: { flexGrow: 1 },
  // The blue fills whatever the form leaves, so the form sits at the bottom like a sheet; the brand is centred in it.
  hero: { flexGrow: 1, minHeight: 300, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.space6, paddingBottom: spacing.space8 + spacing.space6 },
  bubble: { position: 'absolute', borderRadius: radius.radiusFull, backgroundColor: 'rgba(255,255,255,0.10)' },
  brand: { alignItems: 'center' },
  mark: { width: Math.round(MARK_HEIGHT * 377 / 360), height: MARK_HEIGHT, tintColor: colors.white },
  wordmark: { fontSize: 36, lineHeight: 42, fontWeight: '700', letterSpacing: -1, color: colors.white, marginTop: spacing.space4 },
  tagline: { ...typography.body, color: 'rgba(255,255,255,0.88)', textAlign: 'center', marginTop: spacing.space1 },
  sheet: { marginTop: -spacing.space6, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: spacing.space6, paddingTop: spacing.space6 },
  inner: { width: '100%', maxWidth: 430, alignSelf: 'center' },
  title: { ...typography.screenTitle, fontWeight: '700' },
  subtitle: { ...typography.body, lineHeight: 23, marginTop: spacing.space1 },
  body: { gap: spacing.space4, marginTop: spacing.space5 },
});
