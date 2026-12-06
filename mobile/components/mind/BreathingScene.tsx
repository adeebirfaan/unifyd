import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { Animated, Easing, Image, Platform, StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, Line, Path } from 'react-native-svg';

import { breathingScene as palette } from '@/constants/theme';

/**
 * The breathing break's illustration (owner request 2026-12-07: calm, cosy, Poof on a green hill, still Unifyd).
 * Everything here is decorative and hidden from screen readers. Under Reduce Motion nothing moves except the breath
 * guide's own text. Poof's art is never redrawn: it only moves with transforms.
 */

const nativeDriver = Platform.OS !== 'web';
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const POOF = require('../../assets/mascots/poof/poof.png');

/** A value that runs 0 → 1 → 0 forever (or 0 → 1 over and over when not `yoyo`); held at 0 under Reduce Motion. */
function useLoop(duration: number, still: boolean, { yoyo = true, delay = 0 }: { yoyo?: boolean; delay?: number } = {}) {
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (still) { value.stopAnimation(); value.setValue(0); return; }
    const ease = yoyo ? Easing.inOut(Easing.sin) : Easing.linear;
    const step = yoyo
      ? Animated.sequence([Animated.delay(delay), Animated.timing(value, { toValue: 1, duration, easing: ease, useNativeDriver: nativeDriver }), Animated.timing(value, { toValue: 0, duration, easing: ease, useNativeDriver: nativeDriver })])
      : Animated.timing(value, { toValue: 1, duration, easing: ease, useNativeDriver: nativeDriver });
    const loop = Animated.loop(step, { iterations: -1, resetBeforeIteration: true });
    loop.start();
    return () => loop.stop();
  }, [duration, still, yoyo, delay, value]);
  return value;
}

function Cloud({ width }: { width: number }) {
  return <Svg width={width} height={width * 0.5} viewBox="0 0 120 60">
    <Path d="M20 54 C6 54 2 40 12 34 C10 22 24 16 34 22 C38 8 58 4 68 16 C78 8 96 12 96 28 C110 28 116 40 110 48 C106 54 100 54 96 54 Z" fill={palette.cloud} opacity={0.85} />
  </Svg>;
}

function DriftingCloud({ width, still, distance, duration, style }: { width: number; still: boolean; distance: number; duration: number; style: object }) {
  const drift = useLoop(duration, still);
  return <Animated.View style={[styles.absolute, style, { transform: [{ translateX: drift.interpolate({ inputRange: [0, 1], outputRange: [0, distance] }) }] }]}>
    <Cloud width={width} />
  </Animated.View>;
}

/** The sky: a pale brand-blue gradient with two slow clouds, behind the whole page. */
export function BreathingSky({ still }: { still: boolean }) {
  return <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <LinearGradient colors={[palette.skyTop, palette.skyMiddle, palette.skyBottom]} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
    <DriftingCloud width={130} still={still} distance={-14} duration={28000} style={{ top: '14%', right: -18 }} />
    <DriftingCloud width={100} still={still} distance={12} duration={34000} style={{ top: '28%', left: -14 }} />
  </View>;
}

const RAYS = Array.from({ length: 8 }, (_, index) => (index * Math.PI) / 4);

/**
 * The sun is the breathing guide: its core grows on "in" and shrinks on "out" (driven by `scale`, SMALL → 1), the rays
 * turn slowly and follow the breath, and a soft glow brightens at the top of each breath. `children` sit on the core.
 */
export function BreathingSun({ scale, small, size, still, progress, fraction, ring, ringColor, children, testID }: {
  scale: Animated.Value; small: number; size: number; still: boolean;
  /** 0 → 1 over the current step (lead-in or phase); drawn as a ring around the core while `ring` is true. */
  progress: Animated.Value; ring: boolean; ringColor: string;
  /** The same progress from the screen's timer, used on web, where an animated SVG prop leaks onto the DOM. */
  fraction: number;
  children: ReactNode; testID?: string;
}) {
  const turn = useLoop(120000, still, { yoyo: false });
  const ringRadius = size * 0.355;
  const circumference = 2 * Math.PI * ringRadius;
  const core = size * 0.62;
  const centre = size / 2;
  const breath = (from: number, to: number) => scale.interpolate({ inputRange: [small, 1], outputRange: [from, to], extrapolate: 'clamp' });
  return <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <Animated.View pointerEvents="none" style={[styles.absolute, { width: size * 0.92, height: size * 0.92, borderRadius: size, backgroundColor: palette.sunGlow, opacity: breath(0, 0.8), transform: [{ scale: breath(0.75, 1) }] }]} />
    <Animated.View pointerEvents="none" style={[styles.absolute, { width: size, height: size, transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }, { scale: breath(0.86, 1.04) }] }]}>
      <Svg width={size} height={size}>
        {RAYS.map((angle) => {
          const inner = size * 0.41, outer = size * 0.48;
          return <Line key={angle} x1={centre + Math.cos(angle) * inner} y1={centre + Math.sin(angle) * inner} x2={centre + Math.cos(angle) * outer} y2={centre + Math.sin(angle) * outer}
            stroke={palette.sunRay} strokeWidth={size * 0.035} strokeLinecap="round" opacity={0.9} />;
        })}
      </Svg>
    </Animated.View>
    <Animated.View testID={testID} style={{ width: core, height: core, borderRadius: core / 2, backgroundColor: palette.sunCore, transform: [{ scale }] }} />
    {/* How long this step lasts: the ring fills once per breath-in, hold, breath-out or rest. */}
    {ring && <Svg testID="breathing-ring" width={size} height={size} style={[styles.absolute, { transform: [{ rotate: '-90deg' }] }]} pointerEvents="none">
      <Circle cx={centre} cy={centre} r={ringRadius} stroke={palette.ringTrack} strokeWidth={5} fill="none" />
      {Platform.OS === 'web'
        ? <Circle cx={centre} cy={centre} r={ringRadius} stroke={ringColor} strokeWidth={5} fill="none" strokeLinecap="round"
            strokeDasharray={`${circumference} ${circumference}`} strokeDashoffset={circumference * (1 - Math.min(1, Math.max(0, fraction)))} />
        : <AnimatedCircle cx={centre} cy={centre} r={ringRadius} stroke={ringColor} strokeWidth={5} fill="none" strokeLinecap="round"
            strokeDasharray={`${circumference} ${circumference}`} strokeDashoffset={progress.interpolate({ inputRange: [0, 1], outputRange: [circumference, 0] })} />}
    </Svg>}
    <View style={[StyleSheet.absoluteFill, styles.centre]} pointerEvents="none">{children}</View>
  </View>;
}

function Flower({ still, delay, size = 30 }: { still: boolean; delay: number; size?: number }) {
  const sway = useLoop(6000, still, { delay });
  return <Animated.View style={{ width: size, height: size * 1.5, transformOrigin: 'bottom', transform: [{ rotate: sway.interpolate({ inputRange: [0, 1], outputRange: ['-3deg', '3deg'] }) }] }}>
    <Svg width={size} height={size * 1.5} viewBox="0 0 20 30">
      <Path d="M10 12 C10 18 9 24 10 30" stroke={palette.stem} strokeWidth={1.8} fill="none" strokeLinecap="round" />
      <Path d="M10 22 C13 19 16 20 16 20 C14 23 12 23 10 23" fill={palette.stem} />
      {[0, 72, 144, 216, 288].map((angle) => <Ellipse key={angle} cx={10} cy={5.5} rx={3} ry={4.2} fill={palette.petal} transform={`rotate(${angle} 10 9)`} />)}
      <Circle cx={10} cy={9} r={2.6} fill={palette.flowerCentre} />
    </Svg>
  </Animated.View>;
}

function Grass({ size = 22 }: { size?: number }) {
  return <Svg width={size} height={size * 0.8} viewBox="0 0 20 16">
    <Path d="M4 16 C4 10 2 6 1 4 M9 16 C9 9 9 5 10 1 M14 16 C14 10 16 7 18 5" stroke={palette.grass} strokeWidth={2} fill="none" strokeLinecap="round" />
  </Svg>;
}

/**
 * The hill at the foot of the page, with Poof standing on it. Poof breathes with the student: he swells and rises on
 * each breath in, stays still on the holds, and settles on each breath out (following the sun's `scale`); he floats
 * slowly only while waiting, and hops when the session is done (`celebrate`).
 */
export function BreathingHill({ scale, small, still, breathing, celebrate, height, bottomInset }: { scale: Animated.Value; small: number; still: boolean; breathing: boolean; celebrate: boolean; height: number; bottomInset: number }) {
  // A slow idle float only while waiting; during the session Poof follows the breath alone (one rhythm).
  const float = useLoop(4000, still || breathing);
  const [hop] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!celebrate || still) return;
    hop.setValue(0);
    const animation = Animated.sequence([
      Animated.timing(hop, { toValue: 1, duration: 220, easing: Easing.out(Easing.quad), useNativeDriver: nativeDriver }),
      Animated.spring(hop, { toValue: 0, friction: 4, tension: 120, useNativeDriver: nativeDriver }),
      Animated.delay(150),
      Animated.timing(hop, { toValue: 0.6, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: nativeDriver }),
      Animated.spring(hop, { toValue: 0, friction: 4, tension: 120, useNativeDriver: nativeDriver }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [celebrate, still, hop]);

  const poofWidth = Math.min(230, height * 0.82);
  const rise = Animated.add(
    Animated.add(float.interpolate({ inputRange: [0, 1], outputRange: [0, -4] }), scale.interpolate({ inputRange: [small, 1], outputRange: [0, -12], extrapolate: 'clamp' })),
    hop.interpolate({ inputRange: [0, 1], outputRange: [0, -28] }),
  );
  const grow = scale.interpolate({ inputRange: [small, 1], outputRange: [1, 1.07], extrapolate: 'clamp' });
  return <View testID="breathing-scene" style={{ height: height + bottomInset }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Svg width="100%" height="100%" viewBox="0 0 390 200" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
      <Path d="M0 64 C70 36 140 48 200 82 C250 58 320 30 390 44 L390 200 L0 200 Z" fill={palette.hillBack} />
      <Path d="M0 108 C60 84 130 92 190 116 C250 98 320 80 390 92 L390 200 L0 200 Z" fill={palette.hillMiddle} />
      <Path d="M0 150 C90 128 160 134 200 140 C260 132 330 124 390 136 L390 200 L0 200 Z" fill={palette.hillFront} />
    </Svg>
    <View style={[styles.absolute, { left: '9%', bottom: bottomInset + height * 0.12 }]}><Grass /></View>
    <View style={[styles.absolute, { left: '15%', bottom: bottomInset + height * 0.22 }]}><Flower still={still} delay={0} /></View>
    <View style={[styles.absolute, { left: '5%', bottom: bottomInset + height * 0.36 }]}><Grass size={18} /></View>
    <View style={[styles.absolute, { right: '10%', bottom: bottomInset + height * 0.3 }]}><Flower still={still} delay={700} size={26} /></View>
    <View style={[styles.absolute, { right: '18%', bottom: bottomInset + height * 0.08 }]}><Grass /></View>
    <View style={[styles.absolute, { right: '4%', bottom: bottomInset + height * 0.5 }]}><Grass size={16} /></View>
    <Animated.View testID="breathing-poof" style={[styles.absolute, { alignSelf: 'center', left: 0, right: 0, alignItems: 'center', bottom: bottomInset + height * 0.04, transform: [{ translateY: rise }, { scale: grow }] }]}>
      <Image source={POOF} style={{ width: poofWidth, height: poofWidth * 0.8 }} resizeMode="contain" accessibilityIgnoresInvertColors />
    </Animated.View>
  </View>;
}

const styles = StyleSheet.create({
  absolute: { position: 'absolute' },
  centre: { alignItems: 'center', justifyContent: 'center' },
});
