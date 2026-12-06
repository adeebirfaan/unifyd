import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { buttonColors, buttonStyle } from '@/components/AppButton';
import { Text } from '@/components/AppText';

import { BreathingHill, BreathingSky, BreathingSun } from '@/components/mind/BreathingScene';
import type { TranslationKey } from '@/constants/i18n';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { BREATH_LENGTHS, BREATH_PATTERNS, DEFAULT_BREATHING_PREFS, LEAD_IN_MS, breathStep, formatTimeLeft, patternById } from '@/lib/breathing';
import type { BreathLength, BreathPhase, BreathPatternId, BreathingPrefs } from '@/lib/breathing';
import { doneHaptic, phaseHaptic } from '@/lib/breathingHaptics';
import { readBreathingPrefs, writeBreathingPrefs } from '@/lib/breathingPrefs';
import { useAuth } from '@/providers/AuthProvider';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

type Run = { status: 'ready' } | { status: 'running'; startedAt: number; now: number } | { status: 'done' };

// The sun's box (its core is 62% of it); smaller on short phones so Poof's hill stays in view.
const SUN = 240;
const SUN_SHORT = 168;
const SHORT_SCREEN = 760;
// The hill fills the space the content leaves (measured at its tallest, with the choices shown, so Start never makes
// it jump), within these bounds, plus the bottom safe area.
const HILL_MIN = 170;
const HILL_MIN_SHORT = 140;
const HILL_MAX = 280;
const SMALL = 0.6; // core scale after breathing out
const TICK_MS = 200;
const nativeDriver = Platform.OS !== 'web';
const KEEP_AWAKE_TAG = 'unifyd-breathing';

const PHASE_WORDS: Record<BreathPhase, TranslationKey> = {
  in: 'wellbeing.breathe.in', holdIn: 'wellbeing.breathe.hold', out: 'wellbeing.breathe.out', holdOut: 'wellbeing.breathe.rest',
};
const PATTERN_NAMES: Record<BreathPatternId, TranslationKey> = { calm: 'wellbeing.breathe.calm', box: 'wellbeing.breathe.box', deep: 'wellbeing.breathe.deep' };
const PATTERN_STEPS: Record<BreathPatternId, TranslationKey> = { calm: 'wellbeing.breathe.steps.calm', box: 'wellbeing.breathe.steps.box', deep: 'wellbeing.breathe.steps.deep' };

/** A three-way pill choice on the sky, as History's switches. */
function Segmented<T extends string | number>({ label, options, value, onChange, testID }: {
  label: string; options: { value: T; text: string; a11y: string }[]; value: T; onChange: (value: T) => void; testID: string;
}) {
  const { tokens } = useAppearance();
  return <View style={styles.choice}>
    <Text style={[styles.choiceLabel, { color: tokens.mutedText }]}>{label}</Text>
    <View testID={testID} accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.segmented}>
      {options.map((option) => {
        const selected = option.value === value;
        return <Pressable key={String(option.value)} testID={`${testID}-${option.value}`} accessibilityRole="radio" accessibilityLabel={option.a11y}
          accessibilityState={{ checked: selected }} aria-checked={selected} onPress={() => onChange(option.value)}
          style={[styles.segment, selected && { backgroundColor: tokens.cardBackground }]}>
          <Text style={[styles.segmentText, { color: selected ? tokens.pageAccent : tokens.mutedText }]}>{option.text}</Text>
        </Pressable>;
      })}
    </View>
  </View>;
}

// Wellbeing Phase 2 (SRS-FR-1102): an optional breathing break. A pause, not treatment. Nothing is saved or sent
// except the student's own choice of pattern, length and vibration, on this device.
// Revised 2026-12-07 (owner): patterns with pauses (Calm 4-2-6-2, Box 4-4-4-4, Deep 4-7-8), 1 / 3 / 5 minutes, a 3 s
// "Get ready", a count that goes up with a ring showing how long each step lasts, the time left, soft vibrations at
// each change, and one rhythm on screen: the sun and Poof follow the breath, everything else barely moves.
export default function BreathingScreen() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const reduceMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const [contentHeight, setContentHeight] = useState(0);
  const [prefs, setPrefs] = useState<BreathingPrefs>(DEFAULT_BREATHING_PREFS);
  const [run, setRun] = useState<Run>({ status: 'ready' });
  const [scale] = useState(() => new Animated.Value(SMALL));
  const [progress] = useState(() => new Animated.Value(0));

  const pattern = patternById(prefs.pattern);
  const step = run.status === 'running' ? breathStep(run.now - run.startedAt, pattern, prefs.length) : null;
  const live = step && !step.done ? step : null;
  const phase = live && !live.lead ? live.phase : null;
  const stepKey = live ? (live.lead ? 'lead' : `${live.cycle}-${live.phaseIndex}`) : null;
  const short = windowHeight < SHORT_SCREEN;
  const hillMin = short ? HILL_MIN_SHORT : HILL_MIN;
  const hill = contentHeight ? Math.min(HILL_MAX, Math.max(hillMin, windowHeight - contentHeight - insets.bottom)) : hillMin + 20;

  useFocusEffect(useCallback(() => {
    let active = true;
    void readBreathingPrefs(userId).then((saved) => { if (active) setPrefs(saved); });
    return () => { active = false; };
  }, [userId]));

  useEffect(() => {
    if (run.status !== 'running') return;
    const timer = setInterval(() => {
      const time = Date.now();
      setRun((previous) => {
        if (previous.status !== 'running') return previous;
        return breathStep(time - previous.startedAt, pattern, prefs.length).done ? { status: 'done' } : { ...previous, now: time };
      });
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [run.status, pattern, prefs.length]);

  // The screen stays on only while a session runs (a 3- or 5-minute session outlasts most auto-lock settings), and is
  // released on Stop, Done, or leaving the page. Web is skipped; any failure is ignored.
  const running = run.status === 'running';
  useEffect(() => {
    if (!running || Platform.OS === 'web') return;
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => undefined);
    return () => { deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => undefined); };
  }, [running]);

  // One move per step, timed from what is left of it: the core grows on "in", holds still on the pauses, shrinks on
  // "out". The ring fills over the step. Under Reduce Motion the core stays still and the ring moves in small steps.
  const leftMs = live ? (live.lead ? LEAD_IN_MS - (run.status === 'running' ? run.now - run.startedAt : 0) : live.phaseMs - live.phaseElapsedMs) : 0;
  const target = phase === 'in' || phase === 'holdIn' ? 1 : SMALL;
  useEffect(() => {
    if (!stepKey) return;
    if (reduceMotion) { scale.stopAnimation(); scale.setValue(0.8); return; }
    const animation = Animated.parallel([
      Animated.timing(scale, { toValue: target, duration: Math.max(0, leftMs), easing: Easing.inOut(Easing.sin), useNativeDriver: nativeDriver }),
      Animated.sequence([
        Animated.timing(progress, { toValue: 0, duration: 0, useNativeDriver: false }),
        Animated.timing(progress, { toValue: 1, duration: Math.max(0, leftMs), easing: Easing.linear, useNativeDriver: false }),
      ]),
    ]);
    animation.start();
    return () => animation.stop();
    // Only a new step restarts the move; `leftMs` is read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepKey, reduceMotion]);

  const stepFraction = live ? (live.lead ? 1 - leftMs / LEAD_IN_MS : live.phaseElapsedMs / live.phaseMs) : 0;
  useEffect(() => {
    if (reduceMotion && stepKey) progress.setValue(Math.min(1, Math.round(stepFraction * 4) / 4));
  }, [reduceMotion, stepKey, stepFraction, progress]);

  // Spoken and felt cues at each change.
  useEffect(() => {
    if (!phase) return;
    AccessibilityInfo.announceForAccessibility(t(PHASE_WORDS[phase]));
    if (prefs.haptics && Platform.OS !== 'web') phaseHaptic(phase);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepKey]);
  useEffect(() => {
    if (run.status !== 'done') return;
    AccessibilityInfo.announceForAccessibility(t('wellbeing.breathe.doneTitle'));
    if (prefs.haptics && Platform.OS !== 'web') doneHaptic();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run.status]);

  function savePrefs(next: BreathingPrefs) {
    setPrefs(next);
    writeBreathingPrefs(userId, next);
  }

  function start() {
    const time = Date.now();
    scale.setValue(SMALL);
    progress.setValue(0);
    setRun({ status: 'running', startedAt: time, now: time });
  }

  function stop() {
    scale.stopAnimation(); progress.stopAnimation();
    scale.setValue(SMALL); progress.setValue(0);
    setRun({ status: 'ready' });
  }

  const sunSize = short ? SUN_SHORT : SUN;
  const headline = run.status === 'done' ? t('wellbeing.breathe.doneTitle') : live?.lead ? t('wellbeing.breathe.ready') : phase ? t(PHASE_WORDS[phase]) : null;
  // While breathing, the line under the title shows the pattern's steps, so the next step is never a surprise.
  const intro = run.status === 'done' ? t('wellbeing.breathe.doneBody') : live?.lead ? t('wellbeing.breathe.readyBody') : live ? t(PATTERN_STEPS[pattern.id]) : t('wellbeing.breathe.intro');
  const vibrationColors = prefs.haptics ? { background: tokens.cardBackground, text: tokens.pageAccent } : { background: 'transparent', text: tokens.mutedText };

  return (
    <View style={styles.root}>
      <BreathingSky still={reduceMotion} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} bounces={false}>
        <View onLayout={(event) => { const measured = event.nativeEvent.layout.height; setContentHeight((previous) => Math.max(previous, measured)); }} style={[styles.content, { paddingTop: insets.top + spacing.space4 }]}>
          <View style={styles.header}>
            <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('common.back')} style={styles.back}>
              <Ionicons name="arrow-back" size={22} color={tokens.screenText} />
            </Pressable>
            <Pressable testID="breathing-vibration" accessibilityRole="switch" accessibilityLabel={t('wellbeing.breathe.vibration')} accessibilityState={{ checked: prefs.haptics }} aria-checked={prefs.haptics}
              onPress={() => savePrefs({ ...prefs, haptics: !prefs.haptics })}
              style={({ pressed }) => [styles.vibration, { backgroundColor: vibrationColors.background, borderColor: prefs.haptics ? tokens.cardBackground : tokens.border }, pressed && styles.pressed]}>
              <Ionicons name={prefs.haptics ? 'phone-portrait' : 'phone-portrait-outline'} size={16} color={vibrationColors.text} />
              <Text style={[styles.vibrationText, { color: vibrationColors.text }]}>{t('wellbeing.breathe.vibration')}</Text>
            </Pressable>
          </View>
          <Text accessibilityRole="header" style={[styles.title, { color: tokens.screenText }]}>{t('wellbeing.breathe.title')}</Text>
          <Text style={[styles.intro, { color: tokens.mutedText }]}>{intro}</Text>

          <View style={styles.stage}>
            <BreathingSun testID="breathing-circle" scale={scale} small={SMALL} size={sunSize} still={reduceMotion} progress={progress} fraction={stepFraction} ring={!!live} ringColor={tokens.pageAccent}>
              {run.status === 'done'
                ? <Ionicons name="checkmark" size={48} color={tokens.screenText} />
                : phase && live && !live.lead && <Text testID="breathing-count" style={[styles.count, { color: tokens.screenText }]} importantForAccessibility="no" accessibilityElementsHidden>{live.count}</Text>}
            </BreathingSun>
            {headline && <Text testID="breathing-phase" accessibilityLiveRegion="polite" style={[styles.phase, { color: tokens.screenText }]}>{headline}</Text>}
            {live && !live.lead && <View style={styles.progressRow} accessible accessibilityRole="progressbar" accessibilityLabel={t('wellbeing.breathe.left', { time: formatTimeLeft(live.sessionLeftMs) })}>
              <View style={[styles.track, { backgroundColor: 'rgba(255,255,255,0.7)' }]}><View style={[styles.fill, { width: `${live.sessionProgress * 100}%`, backgroundColor: tokens.pageAccent }]} /></View>
              <Text testID="breathing-left" style={[styles.left, { color: tokens.mutedText }]}>{t('wellbeing.breathe.left', { time: formatTimeLeft(live.sessionLeftMs) })}</Text>
            </View>}
          </View>

          {run.status === 'ready' && <View style={styles.choices}>
            <Segmented testID="breathing-pattern" label={t('wellbeing.breathe.pattern')} value={pattern.id}
              onChange={(value) => savePrefs({ ...prefs, pattern: value })}
              options={BREATH_PATTERNS.map((item) => ({ value: item.id, text: t(PATTERN_NAMES[item.id]), a11y: `${t(PATTERN_NAMES[item.id])}: ${t(PATTERN_STEPS[item.id])}` }))} />
            <Text testID="breathing-steps" style={[styles.steps, { color: tokens.screenText }]}>{t(PATTERN_STEPS[pattern.id])}</Text>
            <Segmented<BreathLength> testID="breathing-length" label={t('wellbeing.breathe.length')} value={prefs.length}
              onChange={(value) => savePrefs({ ...prefs, length: value })}
              options={BREATH_LENGTHS.map((count) => ({ value: count, text: t('wellbeing.breathe.minutes', { count }), a11y: count === 1 ? t('wellbeing.breathe.minuteOne') : t('wellbeing.breathe.minutesMany', { count }) }))} />
          </View>}

          {run.status === 'running'
            ? <Pressable testID="breathing-stop" accessibilityRole="button" onPress={stop} style={({ pressed }) => [styles.button, buttonStyle('secondary', tokens, true), styles.stopFill, pressed && styles.pressed]}>
                <Text style={[styles.buttonText, { color: buttonColors('secondary', tokens, true).text }]}>{t('wellbeing.breathe.stop')}</Text>
              </Pressable>
            : <Pressable testID="breathing-start" accessibilityRole="button" onPress={start} style={({ pressed }) => [styles.button, buttonStyle('primary', tokens), pressed && styles.pressed]}>
                <Text style={[styles.buttonText, { color: colors.white }]}>{t(run.status === 'done' ? 'wellbeing.breathe.again' : 'wellbeing.breathe.start')}</Text>
              </Pressable>}
          {run.status === 'done' && <Pressable testID="breathing-close" accessibilityRole="button" onPress={() => router.back()} style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
            <Text style={[styles.buttonText, { color: tokens.pageAccent }]}>{t('wellbeing.breathe.close')}</Text>
          </Pressable>}
          <Text style={[styles.note, { color: tokens.mutedText }]}>{t('wellbeing.breathe.note')}</Text>
        </View>
        <View style={styles.spacer} />
        <BreathingHill scale={scale} small={SMALL} still={reduceMotion} breathing={run.status === 'running'} celebrate={run.status === 'done'} height={hill} bottomInset={insets.bottom} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flexGrow: 1 },
  content: { paddingHorizontal: spacing.space6, width: '100%', maxWidth: 520, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.space2 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -spacing.space3 },
  vibration: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: radius.radiusFull, paddingHorizontal: spacing.space3 },
  vibrationText: { ...typography.label, fontWeight: '600' },
  title: { ...typography.screenTitle },
  intro: { ...typography.body, lineHeight: 23, marginTop: spacing.space1 },
  stage: { alignItems: 'center', marginTop: spacing.space3, marginBottom: spacing.space4, gap: spacing.space2 },
  count: { ...typography.display, fontSize: 44, lineHeight: 52, fontWeight: '700' },
  phase: { ...typography.screenTitle, minHeight: 34 },
  progressRow: { width: '70%', alignItems: 'center', gap: spacing.space1 },
  track: { width: '100%', height: 4, borderRadius: radius.radiusFull, overflow: 'hidden' },
  fill: { height: 4, borderRadius: radius.radiusFull },
  left: { ...typography.label, fontVariant: ['tabular-nums'] },
  choices: { gap: spacing.space2, marginBottom: spacing.space4 },
  choice: { gap: spacing.space1 },
  choiceLabel: { ...typography.label, fontWeight: '600' },
  segmented: { flexDirection: 'row', borderRadius: radius.radiusFull, padding: 3, backgroundColor: 'rgba(255,255,255,0.55)' },
  segment: { flex: 1, minHeight: 44, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center' },
  segmentText: { ...typography.label, fontWeight: '700' },
  steps: { ...typography.label, textAlign: 'center', marginBottom: spacing.space1 },
  button: { minHeight: 56, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.space5 },
  // The outlined Stop is filled white so it reads on the sky.
  stopFill: { backgroundColor: 'rgba(255,255,255,0.75)' },
  close: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: spacing.space1 },
  buttonText: { ...typography.body, fontWeight: '700' },
  pressed: { opacity: 0.7 },
  note: { ...typography.label, lineHeight: 18, marginTop: spacing.space3, textAlign: 'center' },
  spacer: { flexGrow: 1 },
});
