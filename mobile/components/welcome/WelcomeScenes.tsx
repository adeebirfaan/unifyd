import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import type { ComponentProps, ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Text } from '@/components/AppText';
import { FinanceNumber } from '@/components/FinanceNumber';
import { PoofMascot } from '@/components/mascot/PoofMascot';
import { colors, radius, spacing } from '@/constants/theme';
import { CARD_SHADES } from '@/lib/cardShades';
import { POOF_GREETING_MS, PoofTransformation } from '@/components/welcome/PoofTransformation';
import { useI18n } from '@/providers/LanguageProvider';

// Welcome tour pictures (2026-12-06). Drawn from the app's own shapes (cards, chips, rings, Poof) on the brand blue;
// every motion is a transform or opacity on RN Animated, and nothing moves under Reduce Motion.

type IconName = ComponentProps<typeof Ionicons>['name'];
export type SceneProps = { active: boolean; still: boolean };

const WHITE = colors.white;
const CHIP = '#0A3F94';
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** 0 → 1 → 0 forever while the page is in view (held at 0.5 when still). */
function useLoop(active: boolean, still: boolean, duration: number, delay = 0) {
  const [value] = useState(() => new Animated.Value(0.5));
  useEffect(() => {
    if (!active || still) { value.stopAnimation(); value.setValue(0.5); return; }
    value.setValue(0);
    const half = { duration: duration / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true };
    const loop = Animated.loop(Animated.sequence([Animated.timing(value, { ...half, toValue: 1 }), Animated.timing(value, { ...half, toValue: 0 })]));
    const timer = setTimeout(() => loop.start(), delay);
    return () => { clearTimeout(timer); loop.stop(); };
  }, [active, still, duration, delay, value]);
  return value;
}

/** 0 → 1 each time the page comes into view (1 straight away when still). */
function useEntrance(active: boolean, still: boolean, delay = 0) {
  const [value] = useState(() => new Animated.Value(still ? 1 : 0));
  useEffect(() => {
    if (still) { value.setValue(1); return; }
    if (!active) { value.setValue(0); return; }
    const spring = Animated.spring(value, { toValue: 1, delay, friction: 7, tension: 50, useNativeDriver: true });
    spring.start();
    return () => spring.stop();
  }, [active, still, delay, value]);
  return value;
}

/** Hovers its child up and down a few points. */
function Float({ active, still, duration = 3200, delay = 0, distance = 6, style, children }: SceneProps & { duration?: number; delay?: number; distance?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const loop = useLoop(active, still, duration, delay);
  return <Animated.View style={[style, { transform: [{ translateY: loop.interpolate({ inputRange: [0, 1], outputRange: [-distance, distance] }) }] }]}>{children}</Animated.View>;
}

/** Pops in (fade + rise + grow) when the page comes into view. */
function PopIn({ active, still, delay = 0, style, children }: SceneProps & { delay?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const enter = useEntrance(active, still, delay);
  return <Animated.View style={[style, { opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }, { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) }] }]}>{children}</Animated.View>;
}

function Chip({ icon, label, wrap = false }: { icon: IconName; label: string; wrap?: boolean }) {
  return <View style={[styles.chip, wrap && styles.chipWrap]}><Ionicons name={icon} size={15} color={WHITE} /><Text style={styles.chipText} numberOfLines={wrap ? 2 : 1}>{label}</Text></View>;
}

/** The soft cyan glow behind each picture; it breathes slowly. */
function Glow({ active, still, size = 260 }: SceneProps & { size?: number }) {
  const loop = useLoop(active, still, 5200);
  return <Animated.View pointerEvents="none" style={[styles.glow, { width: size, height: size, borderRadius: size / 2, marginLeft: -size / 2, marginTop: -size / 2, opacity: loop.interpolate({ inputRange: [0, 1], outputRange: [0.32, 0.5] }), transform: [{ scale: loop.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.04] }) }] }]} />;
}

function Stage({ children }: { children: ReactNode }) {
  return <View style={styles.stage} aria-hidden importantForAccessibility="no-hide-descendants">{children}</View>;
}

// 1 — The Home deck fans out.
export function DeckScene({ active, still }: SceneProps) {
  const { t } = useI18n();
  const fan = useEntrance(active, still, 120);
  const cards: { key: string; label: string; icon: IconName; shade: string; rotate: number; x: number; y: number }[] = [
    { key: 'wellbeing', label: t('welcome.cardWellbeing'), icon: 'heart-outline', shade: CARD_SHADES.indigo, rotate: -14, x: -26, y: -46 },
    { key: 'studies', label: t('welcome.cardStudies'), icon: 'school-outline', shade: CARD_SHADES.navy, rotate: -8, x: -12, y: -24 },
    { key: 'finance', label: t('welcome.cardFinance'), icon: 'wallet-outline', shade: CARD_SHADES.midnight, rotate: -3, x: -4, y: -6 },
  ];
  return <Stage>
    <Glow active={active} still={still} />
    <Float active={active} still={still} duration={4200} distance={5} style={styles.deck}>
      {cards.map((card) => <Animated.View key={card.key} style={[styles.card, styles.deckCard, { backgroundColor: card.shade, transform: [
        { translateX: fan.interpolate({ inputRange: [0, 1], outputRange: [0, card.x] }) },
        { translateY: fan.interpolate({ inputRange: [0, 1], outputRange: [0, card.y] }) },
        { rotate: fan.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${card.rotate}deg`] }) }] }]}>
        <View style={styles.cardHead}><View style={styles.cardIcon}><Ionicons name={card.icon} size={16} color={WHITE} /></View><Text style={styles.cardLabel}>{card.label}</Text></View>
      </Animated.View>)}
      <LinearGradient colors={colors.brandGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.card, styles.deckCard, styles.frontCard]}>
        <View style={styles.cardHead}><View style={styles.cardIcon}><Ionicons name="grid-outline" size={16} color={WHITE} /></View><Text style={styles.cardLabel}>{t('welcome.cardOverview')}</Text></View>
        <View><Text style={styles.cardSmall}>{t('welcome.spentMonth')}</Text><FinanceNumber style={styles.cardMoney}>RM 412.50</FinanceNumber></View>
      </LinearGradient>
      <PopIn active={active} still={still} delay={650} style={styles.deckPoof}><PoofMascot variant="idle" size={64} interactive={false} backdrop="disc" testID="welcome-poof-deck" /></PopIn>
    </Float>
  </Stage>;
}

// 2 — A receipt is read: a scan line sweeps, the figures pop out as chips.
export function MoneyScene({ active, still }: SceneProps) {
  const { t } = useI18n();
  const scan = useLoop(active, still, 2600);
  return <Stage>
    <Glow active={active} still={still} />
    <Float active={active} still={still} duration={4000} distance={4}>
      <View style={styles.receipt}>
        <View style={[styles.line, styles.lineShort, styles.lineDark]} />
        {[0.9, 0.7, 0.8, 0.55].map((width, index) => <View key={index} style={[styles.line, { width: `${width * 100}%` }]} />)}
        <View style={styles.receiptRule} />
        <View style={styles.receiptTotal}><View style={[styles.line, styles.lineShort, styles.lineDark]} /><View style={[styles.line, styles.lineTiny, styles.lineDark]} /></View>
        <Animated.View pointerEvents="none" style={[styles.scanLine, { opacity: still ? 0 : 1, transform: [{ translateY: scan.interpolate({ inputRange: [0, 1], outputRange: [6, 168] }) }] }]} />
      </View>
    </Float>
    <PopIn active={active} still={still} delay={300} style={[styles.spot, { top: '16%', right: '6%' }]}><Float active={active} still={still} delay={200}><View style={styles.chip}><Ionicons name="receipt-outline" size={15} color={WHITE} /><FinanceNumber style={styles.chipMoney}>RM 12.50</FinanceNumber></View></Float></PopIn>
    <PopIn active={active} still={still} delay={520} style={[styles.spot, { top: '46%', left: '5%' }]}><Float active={active} still={still} delay={600}><Chip icon="fast-food-outline" label={t('welcome.chipFood')} /></Float></PopIn>
    <PopIn active={active} still={still} delay={740} style={[styles.spot, { bottom: '10%', right: '9%' }]}><Float active={active} still={still} delay={1000}><View style={styles.ringChip}><Ring size={34} stroke={4} progress={0.64} active={active} still={still} /><View><Text style={styles.chipText}>{t('welcome.chipBudget')}</Text><FinanceNumber style={styles.chipMoney}>64%</FinanceNumber></View></View></Float></PopIn>
  </Stage>;
}

/** A progress ring that draws itself in when the page comes into view. */
function Ring({ size, stroke, progress, active, still, track = 'rgba(255,255,255,0.22)' }: SceneProps & { size: number; stroke: number; progress: number; track?: string }) {
  const [draw] = useState(() => new Animated.Value(still ? 1 : 0));
  useEffect(() => {
    if (still) { draw.setValue(1); return; }
    if (!active) { draw.setValue(0); return; }
    const run = Animated.timing(draw, { toValue: 1, duration: 1200, delay: 250, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    run.start();
    return () => run.stop();
  }, [active, still, draw]);
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  return <Svg width={size} height={size} style={styles.ringSvg}>
    <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
    {/* On web the animated circle leaks a non-DOM prop (collapsable), so the ring is drawn finished there. */}
    {Platform.OS === 'web' ? <Circle cx={size / 2} cy={size / 2} r={r} stroke={WHITE} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${length} ${length}`} strokeDashoffset={length * (1 - progress)} />
      : <AnimatedCircle cx={size / 2} cy={size / 2} r={r} stroke={WHITE} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${length} ${length}`}
      strokeDashoffset={draw.interpolate({ inputRange: [0, 1], outputRange: [length, length * (1 - progress)] })} />}
  </Svg>;
}

// 3 — Studies and wellbeing together (4-page tour, owner decision 2026-12-08): the Focus ring beside a breathing
// circle (in 4 s, out 6 s, as the Breathing break), with one study chip and one wellbeing chip.
export function StudyWellScene({ active, still }: SceneProps) {
  const { t } = useI18n();
  const [breath] = useState(() => new Animated.Value(0.5));
  useEffect(() => {
    if (!active || still) { breath.stopAnimation(); breath.setValue(0.5); return; }
    breath.setValue(0);
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(breath, { toValue: 1, duration: 4000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(breath, { toValue: 0, duration: 6000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [active, still, breath]);
  const grow = (from: number, to: number) => ({ transform: [{ scale: breath.interpolate({ inputRange: [0, 1], outputRange: [from, to] }) }] });
  return <Stage>
    <Glow active={active} still={still} size={300} />
    <View style={styles.pair}>
      <Float active={active} still={still} duration={4400} distance={4}>
        <View style={styles.focusSmall}>
          <Ring size={132} stroke={9} progress={0.72} active={active} still={still} />
          <View style={styles.focusCentre}><Text style={styles.focusLabel}>{t('welcome.focus')}</Text><FinanceNumber style={styles.focusTimeSmall}>25:00</FinanceNumber></View>
        </View>
      </Float>
      <View style={styles.breathSmall}>
        <Animated.View style={[styles.breathRing, styles.breathOuterSmall, grow(0.78, 1.06)]} />
        <Animated.View style={[styles.breathRing, styles.breathMiddleSmall, grow(0.84, 1.04)]} />
        <View style={styles.breathCoreSmall}><Ionicons name="leaf-outline" size={30} color={colors.brandBlue} /></View>
      </View>
    </View>
    <PopIn active={active} still={still} delay={300} style={[styles.spot, { top: '12%', left: '6%' }]}><Float active={active} still={still} delay={100}><Chip icon="calendar-outline" label={t('welcome.chipDue')} /></Float></PopIn>
    <PopIn active={active} still={still} delay={520} style={[styles.spot, { bottom: '12%', right: '6%' }]}><Float active={active} still={still} delay={900}><Chip icon="happy-outline" label={t('welcome.chipMood')} /></Float></PopIn>
  </Stage>;
}

export function MeetPoofScene({ active, still }: SceneProps) {
  const { t } = useI18n();
  const hello = useEntrance(active, still, POOF_GREETING_MS);
  return <Stage>
    <Glow active={active} still={still} />
    <View style={styles.meetStage}>
      {(active || still) && <PoofTransformation still={still} />}
      <Animated.View style={[styles.bubble, { opacity: hello, transform: [{ translateY: hello.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }, { scale: hello.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]}>
        <Text style={styles.bubbleText}>{t('welcome.poofHi')}</Text>
        <View style={styles.bubbleTail} />
      </Animated.View>
    </View>
  </Stage>;
}

const styles = StyleSheet.create({
  stage: { flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center' },
  glow: { position: 'absolute', left: '50%', top: '50%', backgroundColor: colors.brandCyan },
  spot: { position: 'absolute' },
  chip: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: spacing.space2, paddingHorizontal: spacing.space3, borderRadius: radius.radiusFull, backgroundColor: CHIP, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', maxWidth: 190 },
  chipWrap: { maxWidth: undefined, borderRadius: radius.radiusLg, paddingVertical: spacing.space2 },
  chipText: { color: WHITE, fontSize: 13, fontWeight: '600', flexShrink: 1 },
  chipMoney: { color: WHITE, fontSize: 14 },
  ringChip: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2, padding: spacing.space2, paddingRight: spacing.space4, borderRadius: radius.radiusLg, backgroundColor: CHIP, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  ringSvg: { transform: [{ rotate: '-90deg' }] },
  deck: { width: 250, height: 156, marginTop: 40 },
  card: { borderRadius: radius.radiusLg, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  deckCard: { position: 'absolute', left: 0, top: 0, width: 250, height: 156, padding: spacing.space4, justifyContent: 'space-between' },
  frontCard: { shadowColor: '#001A4D', shadowOpacity: 0.35, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 8 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2 },
  cardIcon: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.2)' },
  cardLabel: { color: WHITE, fontSize: 15, fontWeight: '600' },
  cardSmall: { color: 'rgba(255,255,255,0.85)', fontSize: 13 },
  cardMoney: { color: WHITE, fontSize: 28 },
  deckPoof: { position: 'absolute', right: -22, top: -58 },
  receipt: { width: 168, height: 200, borderRadius: radius.radiusMd, backgroundColor: WHITE, padding: spacing.space4, gap: spacing.space3, overflow: 'hidden', shadowColor: '#001A4D', shadowOpacity: 0.3, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
  line: { height: 7, borderRadius: 4, backgroundColor: '#E4E7EC' },
  lineShort: { width: '50%' }, lineTiny: { width: '28%' }, lineDark: { backgroundColor: '#98A2B3' },
  receiptRule: { height: 1, borderTopWidth: 1, borderStyle: 'dashed', borderColor: '#98A2B3' },
  receiptTotal: { flexDirection: 'row', justifyContent: 'space-between' },
  scanLine: { position: 'absolute', left: 0, right: 0, top: 0, height: 3, backgroundColor: colors.brandCyan, shadowColor: colors.brandCyan, shadowOpacity: 0.9, shadowRadius: 8, shadowOffset: { width: 0, height: 0 } },
  pair: { flexDirection: 'row', alignItems: 'center', gap: spacing.space5 },
  focusSmall: { width: 132, height: 132, alignItems: 'center', justifyContent: 'center' },
  focusCentre: { position: 'absolute', alignItems: 'center' },
  focusLabel: { color: 'rgba(255,255,255,0.85)', fontSize: 13, fontWeight: '600' },
  focusTimeSmall: { color: WHITE, fontSize: 26 },
  breathSmall: { width: 140, height: 140, alignItems: 'center', justifyContent: 'center' },
  breathRing: { position: 'absolute', borderRadius: 999 },
  breathOuterSmall: { width: 140, height: 140, backgroundColor: 'rgba(255,255,255,0.12)' },
  breathMiddleSmall: { width: 104, height: 104, backgroundColor: 'rgba(255,255,255,0.2)' },
  breathCoreSmall: { width: 68, height: 68, borderRadius: 34, backgroundColor: WHITE, alignItems: 'center', justifyContent: 'center' },
  meetStage: { width: 280, height: 260, alignItems: 'center', justifyContent: 'center' },
  bubble: { position: 'absolute', top: -18, left: 2, backgroundColor: WHITE, borderRadius: radius.radiusLg, paddingHorizontal: spacing.space4, paddingVertical: spacing.space3, shadowColor: '#001A4D', shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 5 },
  bubbleText: { color: colors.brandBlue, fontSize: 17, fontWeight: '700' },
  bubbleTail: { position: 'absolute', bottom: -5, left: 28, width: 14, height: 14, backgroundColor: WHITE, transform: [{ rotate: '45deg' }] },
});
