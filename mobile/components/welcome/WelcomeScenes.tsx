import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import type { ComponentProps, ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { Animated, Easing, Image, Platform, StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Text } from '@/components/AppText';
import { FinanceNumber } from '@/components/FinanceNumber';
import { PoofMascot } from '@/components/mascot/PoofMascot';
import { colors, radius, spacing } from '@/constants/theme';
import { CARD_SHADES } from '@/lib/cardShades';
import { dotAt, mixColour, morphOutline, outlinePath } from '@/lib/shapeMorph';
import { BLOB_OUTLINE, LOGO_DOT, LOGO_OUTLINE, MORPH_VIEW, POOF_DOT, POOF_FILL, POOF_OUTLINE } from '@/components/welcome/poofMorphShapes';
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

// 3 — A Focus ring with the day's study bits hovering around it.
export function StudiesScene({ active, still }: SceneProps) {
  const { t } = useI18n();
  return <Stage>
    <Glow active={active} still={still} />
    <Float active={active} still={still} duration={4400} distance={4}>
      <View style={styles.focusDisc}>
        <Ring size={176} stroke={10} progress={0.72} active={active} still={still} />
        <View style={styles.focusCentre}><Text style={styles.focusLabel}>{t('welcome.focus')}</Text><FinanceNumber style={styles.focusTime}>25:00</FinanceNumber></View>
      </View>
    </Float>
    <PopIn active={active} still={still} delay={300} style={[styles.spot, { top: '10%', left: '5%' }]}><Float active={active} still={still} delay={100}><Chip icon="calendar-outline" label={t('welcome.chipDue')} /></Float></PopIn>
    <PopIn active={active} still={still} delay={520} style={[styles.spot, { top: '42%', right: '4%' }]}><Float active={active} still={still} delay={700}><Chip icon="book-outline" label="BCS2113" /></Float></PopIn>
    <PopIn active={active} still={still} delay={740} style={[styles.spot, { bottom: '9%', left: '9%' }]}><Float active={active} still={still} delay={1200}><Chip icon="checkmark-circle-outline" label={t('welcome.chipTask')} /></Float></PopIn>
  </Stage>;
}

// 4 — A breathing circle (in 4 s, out 6 s, as the Breathing break) and gentle wellbeing chips.
export function WellbeingScene({ active, still }: SceneProps) {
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
    <Glow active={active} still={still} />
    <View style={styles.breathWrap}>
      <Animated.View style={[styles.breathRing, styles.breathOuter, grow(0.78, 1.06)]} />
      <Animated.View style={[styles.breathRing, styles.breathMiddle, grow(0.84, 1.04)]} />
      <View style={styles.breathCore}><Ionicons name="leaf-outline" size={40} color={colors.brandBlue} /></View>
    </View>
    <PopIn active={active} still={still} delay={300} style={[styles.spot, { top: '9%', right: '6%' }]}><Float active={active} still={still} delay={300}><Chip icon="happy-outline" label={t('welcome.chipMood')} /></Float></PopIn>
    <PopIn active={active} still={still} delay={520} style={[styles.spot, { top: '44%', left: '4%' }]}><Float active={active} still={still} delay={900}><Chip icon="leaf-outline" label={t('welcome.chipBreathe')} /></Float></PopIn>
    <PopIn active={active} still={still} delay={740} style={[styles.spot, { bottom: '9%', right: '10%' }]}><Float active={active} still={still} delay={1400}><Chip icon="call-outline" label={t('welcome.chipHelp')} /></Float></PopIn>
  </Stage>;
}

// 5 — Private by design: a shield with four true promises around it.
export function PrivacyScene({ active, still }: SceneProps) {
  const { t } = useI18n();
  const chips: { icon: IconName; label: string }[] = [
    { icon: 'lock-closed-outline', label: t('welcome.chipOnlyYou') }, { icon: 'business-outline', label: t('welcome.chipNoBank') },
    { icon: 'receipt-outline', label: t('welcome.chipNoPhotos') }, { icon: 'sparkles-outline', label: t('welcome.chipTotals') },
  ];
  const chip = (index: number) => <PopIn key={index} active={active} still={still} delay={250 + index * 160} style={styles.privacyChip}><Float active={active} still={still} delay={index * 450} distance={4}><Chip icon={chips[index]!.icon} label={chips[index]!.label} wrap /></Float></PopIn>;
  return <Stage>
    <Glow active={active} still={still} size={280} />
    <View style={styles.privacyRow}>{chip(0)}{chip(1)}</View>
    <Float active={active} still={still} duration={4200} distance={5} style={styles.shieldWrap}>
      <View style={styles.shield}><Ionicons name="shield-checkmark" size={58} color={colors.brandBlue} /></View>
    </Float>
    <View style={styles.privacyRow}>{chip(2)}{chip(3)}</View>
  </Stage>;
}

// 6 — Meet Poof (owner idea 2026-12-06, after local-assets/storyboard.png; option D): the Unifyd mark wiggles, then
// truly morphs, point by point, from the logo's traced outline into a round blob and on into Poof's traced silhouette,
// while the logo's dot glides to Poof's own dot. The real poof.png then fades in exactly over the silhouette, pops,
// waves and says hi. The storyboard is not shipped; Poof's artwork is never redrawn (the silhouette is one flat colour
// shown only until the real image covers it). Outlines: components/welcome/poofMorphShapes.ts.
const SPARKS = [{ x: 68, y: -96, rotate: '20deg' }, { x: 88, y: -78, rotate: '55deg' }, { x: -86, y: -70, rotate: '-40deg' }];
const START_MS = 400;
const WIGGLE_MS = 560;
const MORPH_MS = 1250;
const SPLIT = 0.45;

export function MeetPoofScene({ active, still }: SceneProps) {
  const { t } = useI18n();
  const [progress, setProgress] = useState(0);
  const [wiggle] = useState(() => new Animated.Value(0));
  const [reveal] = useState(() => new Animated.Value(still ? 1 : 0));
  const [pop] = useState(() => new Animated.Value(1));
  const [wave] = useState(() => new Animated.Value(0));
  const [hello] = useState(() => new Animated.Value(still ? 1 : 0));
  useEffect(() => {
    if (still) { wiggle.setValue(0); wave.setValue(0); pop.setValue(1); reveal.setValue(1); hello.setValue(1); return; }
    [wiggle, reveal, wave, hello].forEach((value) => value.setValue(0)); pop.setValue(1);
    let frame = requestAnimationFrame(() => setProgress(0));
    if (!active) return () => cancelAnimationFrame(frame);
    const timing = (value: Animated.Value, toValue: number, duration: number, easing = Easing.inOut(Easing.sin)) => Animated.timing(value, { toValue, duration, easing, useNativeDriver: true });
    const shake = Animated.sequence([timing(wiggle, 1, 120), timing(wiggle, -1, 160), timing(wiggle, 1, 160), timing(wiggle, 0, 120)]);
    const finale = Animated.sequence([
      Animated.parallel([timing(reveal, 1, 260, Easing.out(Easing.quad)), Animated.sequence([timing(pop, 1.08, 150, Easing.out(Easing.quad)), Animated.spring(pop, { toValue: 1, friction: 4, tension: 90, useNativeDriver: true })])]),
      Animated.parallel([
        Animated.sequence([timing(wave, 1, 220), timing(wave, -1, 300), timing(wave, 1, 300), timing(wave, 0, 220)]),
        Animated.sequence([Animated.delay(150), Animated.spring(hello, { toValue: 1, friction: 6, tension: 80, useNativeDriver: true })]),
      ]),
    ]);
    const shakeTimer = setTimeout(() => shake.start(), START_MS);
    // The morph is drawn frame by frame from the clock, so it stays smooth and lands exactly on Poof's outline.
    const morphTimer = setTimeout(() => {
      const begin = Date.now();
      const tick = () => {
        const p = Math.min(1, (Date.now() - begin) / MORPH_MS);
        setProgress(p);
        if (p < 1) frame = requestAnimationFrame(tick); else finale.start();
      };
      frame = requestAnimationFrame(tick);
    }, START_MS + WIGGLE_MS - 60);
    return () => { clearTimeout(shakeTimer); clearTimeout(morphTimer); cancelAnimationFrame(frame); shake.stop(); finale.stop(); };
  }, [active, still, wiggle, reveal, pop, wave, hello]);
  const outline = morphOutline(LOGO_OUTLINE, BLOB_OUTLINE, POOF_OUTLINE, progress, SPLIT);
  const fill = progress <= SPLIT ? WHITE : mixColour(WHITE, POOF_FILL, (progress - SPLIT) / (1 - SPLIT) * 1.4);
  const dot = dotAt(LOGO_DOT, POOF_DOT, (progress - 0.12) / 0.88);
  return <Stage>
    <Glow active={active} still={still} />
    <View style={styles.meetStage}>
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale: pop }] }]}>
        {!still && <Animated.View testID="welcome-morph" style={[StyleSheet.absoluteFill, { opacity: reveal.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ rotate: wiggle.interpolate({ inputRange: [-1, 1], outputRange: ['-9deg', '9deg'] }) }] }]}>
          <Svg width={MORPH_VIEW.width} height={MORPH_VIEW.height} viewBox={`0 0 ${MORPH_VIEW.width} ${MORPH_VIEW.height}`}>
            <Path d={outlinePath(outline)} fill={fill} />
            <Circle cx={dot.cx} cy={dot.cy} r={dot.r} fill={fill} />
          </Svg>
        </Animated.View>}
        <Animated.View style={[styles.meetPoof, { opacity: reveal, transform: [{ rotate: wave.interpolate({ inputRange: [-1, 1], outputRange: ['-7deg', '7deg'] }) }] }]}>
          <Image testID="welcome-poof-meet" source={require('../../assets/mascots/poof/poof.png')} resizeMode="contain" style={styles.meetPoofArt} />
        </Animated.View>
      </Animated.View>
      {SPARKS.map((spark, index) => <Animated.View key={index} style={[styles.spark, { opacity: hello, transform: [{ translateX: spark.x }, { translateY: spark.y }, { rotate: spark.rotate }, { scaleY: hello }] }]} />)}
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
  focusDisc: { width: 176, height: 176, alignItems: 'center', justifyContent: 'center' },
  focusCentre: { position: 'absolute', alignItems: 'center' },
  focusLabel: { color: 'rgba(255,255,255,0.85)', fontSize: 14, fontWeight: '600' },
  focusTime: { color: WHITE, fontSize: 34 },
  breathWrap: { width: 220, height: 220, alignItems: 'center', justifyContent: 'center' },
  breathRing: { position: 'absolute', borderRadius: 999 },
  breathOuter: { width: 220, height: 220, backgroundColor: 'rgba(255,255,255,0.12)' },
  breathMiddle: { width: 164, height: 164, backgroundColor: 'rgba(255,255,255,0.2)' },
  breathCore: { width: 104, height: 104, borderRadius: 52, backgroundColor: WHITE, alignItems: 'center', justifyContent: 'center' },
  privacyRow: { width: '100%', flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: spacing.space4, gap: spacing.space2 },
  privacyChip: { width: '48%' },
  shieldWrap: { marginVertical: spacing.space6 },
  shield: { width: 136, height: 136, borderRadius: 40, backgroundColor: WHITE, alignItems: 'center', justifyContent: 'center', shadowColor: '#001A4D', shadowOpacity: 0.3, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 8 },
  meetStage: { width: 280, height: 260, alignItems: 'center', justifyContent: 'center' },
  meetPoof: { position: 'absolute', top: 70, left: 45 },
  meetPoofArt: { width: 190, height: 152 },
  spark: { position: 'absolute', width: 4, height: 16, borderRadius: 2, backgroundColor: WHITE },
  bubble: { position: 'absolute', top: 0, left: 8, backgroundColor: WHITE, borderRadius: radius.radiusLg, paddingHorizontal: spacing.space4, paddingVertical: spacing.space3, shadowColor: '#001A4D', shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 5 },
  bubbleText: { color: colors.brandBlue, fontSize: 17, fontWeight: '700' },
  bubbleTail: { position: 'absolute', bottom: -5, left: 28, width: 14, height: 14, backgroundColor: WHITE, transform: [{ rotate: '45deg' }] },
});
