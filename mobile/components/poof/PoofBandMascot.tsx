import { useEffect, useState } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, View } from 'react-native';

import { POOF_ASPECT, POOF_IMAGE } from '@/components/mascot/PoofMascot';
import { PoofAssistant } from '@/components/poof/PoofAssistant';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useI18n } from '@/providers/LanguageProvider';

export const BAND_POOF_HEIGHT = 96;
/** The outline's thickness in points. */
const OUTLINE = 2;
// Eight directions: white silhouettes of Poof offset this far behind the artwork read as a thin outline.
const OFFSETS = [[-1, 0], [1, 0], [0, -1], [0, 1], [-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]].map(([x, y]) => [x * OUTLINE, y * OUTLINE]);

/**
 * Poof at the right of the blue band on Finance, Studies and Wellbeing (2026-12-06, owner request). Poof shares the
 * band's blue, so a thin white outline is drawn from white silhouettes of the same image placed just behind it; the
 * artwork itself is shown whole and never redrawn, recoloured or cropped. A gentle float (still under Reduce Motion).
 * Tapping opens the Poof chat.
 */
export function PoofBandMascot({ testID = 'band-poof' }: { testID?: string }) {
  const { t } = useI18n();
  const reduceMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [float] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduceMotion) { float.setValue(0); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(float, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(float, { toValue: 0, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [float, reduceMotion]);

  const width = BAND_POOF_HEIGHT * POOF_ASPECT;
  const translateY = float.interpolate({ inputRange: [0, 1], outputRange: [0, -5] });
  return (
    <>
      <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={t('poof.launch')} accessibilityHint={t('poof.launchHint')}
        onPress={() => setOpen(true)} style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <Animated.View style={{ width, height: BAND_POOF_HEIGHT, transform: [{ translateY }] }}>
          {OFFSETS.map(([x, y], index) => (
            <Image key={index} source={POOF_IMAGE} resizeMode="contain"
              style={[StyleSheet.absoluteFill, styles.silhouette, { transform: [{ translateX: x }, { translateY: y }] }]} />
          ))}
          <View style={StyleSheet.absoluteFill}>
            <Image source={POOF_IMAGE} resizeMode="contain" style={styles.art} accessibilityIgnoresInvertColors />
          </View>
        </Animated.View>
      </Pressable>
      <PoofAssistant visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  button: { padding: 4 },
  pressed: { opacity: 0.85 },
  art: { width: '100%', height: '100%' },
  silhouette: { width: '100%', height: '100%', tintColor: '#FFFFFF' },
});
