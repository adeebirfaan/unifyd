import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { POOF_ASPECT, POOF_IMAGE } from '@/components/mascot/PoofMascot';
import { PoofAssistant } from '@/components/poof/PoofAssistant';
import { useI18n } from '@/providers/LanguageProvider';

export const BAND_POOF_HEIGHT = 144;
/** Poof leans in from the right edge, tilted like a peek (AEON method, owner request 2026-12-06). */
const TILT = '-14deg';
/** Mirrored so Poof's waving hand is on the left, in view, not past the band's edge (owner request 2026-12-06). */
const MIRROR = -1;
/** The outline's thickness in points. */
const OUTLINE = 2;
// Eight directions: white silhouettes of Poof offset this far behind the artwork read as a thin outline.
const OFFSETS = [[-1, 0], [1, 0], [0, -1], [0, 1], [-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]].map(([x, y]) => [x * OUTLINE, y * OUTLINE]);

/**
 * Poof peeking in at the right edge of the blue band on Finance, Studies and Wellbeing (2026-12-06, owner request:
 * static, tilted, like AEON's mascot). The band clips Poof at its right edge and the page's rounded top covers its
 * base; the artwork file itself is never redrawn, recoloured or cropped (only placed, mirrored and rotated). Poof shares the
 * band's blue, so a thin white outline is drawn from white silhouettes of the same image placed just behind it.
 * No animation. Tapping opens the Poof chat.
 */
export function PoofBandMascot({ testID = 'band-poof' }: { testID?: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const width = BAND_POOF_HEIGHT * POOF_ASPECT;
  return (
    <>
      <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={t('poof.launch')} accessibilityHint={t('poof.launchHint')}
        onPress={() => setOpen(true)} style={({ pressed }) => [styles.button, { width, height: BAND_POOF_HEIGHT }, pressed && styles.pressed]}>
        <View style={[StyleSheet.absoluteFill, styles.tilt]}>
          {OFFSETS.map(([x, y], index) => (
            <Image key={index} source={POOF_IMAGE} resizeMode="contain"
              style={[StyleSheet.absoluteFill, styles.silhouette, { transform: [{ translateX: x }, { translateY: y }] }]} />
          ))}
          <View style={StyleSheet.absoluteFill}>
            <Image source={POOF_IMAGE} resizeMode="contain" style={styles.art} accessibilityIgnoresInvertColors />
          </View>
        </View>
      </Pressable>
      <PoofAssistant visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  // Hangs past the band's right edge and below its bottom; the band clips the overhang and the page's lip covers the base.
  // Head level with the title; the base hangs below the band (clipped) and behind the page's lip, like AEON's cat.
  button: { position: 'absolute', right: -30, bottom: -12 },
  // Mirror first, then tilt, so the head still leans in towards the title.
  tilt: { transform: [{ rotate: TILT }, { scaleX: MIRROR }] },
  pressed: { opacity: 0.85 },
  art: { width: '100%', height: '100%' },
  silhouette: { width: '100%', height: '100%', tintColor: '#FFFFFF' },
});
