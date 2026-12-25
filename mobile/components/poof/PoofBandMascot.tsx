import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { POOF_ASPECT } from '@/components/mascot/PoofMascot';
import { PoofAssistant } from '@/components/poof/PoofAssistant';
import { useI18n } from '@/providers/LanguageProvider';

/** 128 pt (was 144; owner request 2026-12-06: a bit smaller, so the title, streak and logo have room). */
export const BAND_POOF_HEIGHT = 128;
/**
 * One curated Poof per module (owner's artwork, 2026-12-06): a coin for Finance, a book for Studies, a heart for Wellbeing.
 * Bundled copies of `assets/brand/poof <module>.png` at 600×480 (the same 5:4 shape as `poof.png`); the item is already in
 * the left hand, so the art is no longer mirrored (the coin's "$" would read backwards).
 */
export type BandPoofArt = 'finance' | 'studies' | 'wellbeing';
const ART: Record<BandPoofArt, number> = {
  finance: require('../../assets/mascots/poof/poof-finance.png'),
  studies: require('../../assets/mascots/poof/poof-studies.png'),
  wellbeing: require('../../assets/mascots/poof/poof-wellbeing.png'),
};
/**
 * Opens the three band pictures once, out of sight, when the tabs start, so Poof is there as soon as a page opens
 * (2026-12-25: on Android each one was opened and faded in only on the page's first visit).
 */
export function PoofBandPreload() {
  return <View pointerEvents="none" style={styles.preload} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    {Object.values(ART).map((source) => <Image key={source} source={source} fadeDuration={0} style={styles.preloadArt} />)}
  </View>;
}

/** Poof leans in from the right edge, tilted like a peek (AEON method, owner request 2026-12-06). */
const TILT = '-14deg';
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
export function PoofBandMascot({ art, testID = 'band-poof' }: { art: BandPoofArt; testID?: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const width = BAND_POOF_HEIGHT * POOF_ASPECT;
  const source = ART[art];
  return (
    <>
      <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={t('poof.launch')} accessibilityHint={t('poof.launchHint')}
        onPress={() => setOpen(true)} style={({ pressed }) => [styles.button, { width, height: BAND_POOF_HEIGHT }, pressed && styles.pressed]}>
        <View style={[StyleSheet.absoluteFill, styles.tilt]}>
          {OFFSETS.map(([x, y], index) => (
            <Image key={index} source={source} resizeMode="contain" fadeDuration={0}
              style={[StyleSheet.absoluteFill, styles.silhouette, { transform: [{ translateX: x }, { translateY: y }] }]} />
          ))}
          <View style={StyleSheet.absoluteFill}>
            <Image source={source} resizeMode="contain" fadeDuration={0} style={styles.art} accessibilityIgnoresInvertColors />
          </View>
        </View>
      </Pressable>
      <PoofAssistant visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  // 112 pt of Poof shows above the page's lip (cap ball to the bottom of the body; 6 pt lower than the exact fit, so the lip's rounded corner never shows the feet); the legs (from 87% of the art's
  // height) and the shadow sit behind the lip, like AEON's cat. Band 154 = Poof top at 24 + 128 + 2; see BrandBand.
  button: { position: 'absolute', right: -26, bottom: 2 },
  tilt: { transform: [{ rotate: TILT }] },
  pressed: { opacity: 0.85 },
  preload: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 }, preloadArt: { position: 'absolute', width: 1, height: 1 },
  art: { width: '100%', height: '100%' },
  silhouette: { width: '100%', height: '100%', tintColor: '#FFFFFF' },
});
