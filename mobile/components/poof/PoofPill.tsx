import { Image, Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/AppText';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

/** The touch area; the pill itself is drawn smaller (`PILL`) and centred in it. */
export const POOF_PILL_HEIGHT = 44;
const PILL = 36;

/**
 * Home's only way into Poof (2026-12-06, owner request): a white pill with a soft white glow at the
 * top centre of the blue band, showing Poof and its name. It replaces the floating speech-bubble
 * launcher. Poof's artwork is shown whole (`contain`), never recoloured or cropped, and holds still.
 */
export function PoofPill({ onPress }: { onPress: () => void }) {
  const { t } = useI18n();
  const { tokens } = useAppearance();
  return (
    <Pressable testID="poof-pill" accessibilityRole="button" accessibilityLabel={t('poof.launch')} accessibilityHint={t('poof.launchHint')}
      onPress={onPress} style={({ pressed }) => [styles.wrap, pressed && styles.pressed]}>
      <View pointerEvents="none" style={styles.glow} />
      <View style={[styles.pill, { backgroundColor: tokens.cardBackground }]}>
        <Image source={require('../../assets/mascots/poof/poof.png')} fadeDuration={0} style={styles.poof} resizeMode="contain" accessibilityIgnoresInvertColors />
        <Text style={[styles.name, { color: tokens.pageAccent }]}>{t('poof.name')}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { height: POOF_PILL_HEIGHT, justifyContent: 'center' },
  pressed: { opacity: 0.85 },
  // The glow: a faint white halo with no hard edge, close to the pill, plus a soft white blur where the platform draws shadows.
  glow: {
    position: 'absolute', left: -3, right: -3, top: (POOF_PILL_HEIGHT - PILL - 6) / 2, height: PILL + 6, borderRadius: radius.radiusFull, backgroundColor: 'rgba(255,255,255,0.18)',
    shadowColor: colors.white, shadowOpacity: 0.7, shadowRadius: 8, shadowOffset: { width: 0, height: 0 },
  },
  pill: { height: PILL, borderRadius: radius.radiusFull, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 6, paddingRight: spacing.space3 },
  poof: { width: 26, height: 26 },
  name: { ...typography.body, fontSize: 15, fontWeight: '600' },
});
