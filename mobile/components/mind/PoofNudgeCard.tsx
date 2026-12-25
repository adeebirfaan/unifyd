import { router } from 'expo-router';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { buttonColors, buttonStyle } from '@/components/AppButton';
import { Text } from '@/components/AppText';
import { POOF_IMAGE } from '@/components/mascot/PoofMascot';
import { radius, spacing, typography } from '@/constants/theme';
import type { Nudge, NudgeAction } from '@/lib/wellbeingNudges';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

const ROUTES = { planner: '/(tabs)/planner', breathing: '/breathing', wallet: '/(tabs)/wallet' } as const satisfies Record<NudgeAction, string>;

/**
 * Poof's heads-up card (2026-12-08): Poof's picture, a short title, one line in Poof's voice, one button that opens
 * the place to help (Studies, Finance or Breathe), and Not now, which hides it for the rest of the day. In-app only,
 * never a notification, never blocking. Shown on Wellbeing and in Home's invite slot.
 */
export function PoofNudgeCard({ nudge, onDismiss, testID }: { nudge: Nudge; onDismiss: () => void; testID: string }) {
  const { tokens } = useAppearance();
  const { t } = useI18n();
  return <View testID={testID} style={[styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
    <View style={styles.top}>
      <Image source={POOF_IMAGE} fadeDuration={0} resizeMode="contain" accessibilityIgnoresInvertColors style={styles.poof} />
      <View style={styles.text}>
        <Text accessibilityRole="header" style={[styles.title, { color: tokens.cardText }]}>{t(nudge.title)}</Text>
        <Text style={[styles.body, { color: tokens.cardMutedText }]}>{t(nudge.body, nudge.params)}</Text>
      </View>
    </View>
    <View style={styles.actions}>
      <Pressable testID={`${testID}-open`} accessibilityRole="button" onPress={() => { onDismiss(); router.push(ROUTES[nudge.action]); }}
        style={({ pressed }) => [styles.button, buttonStyle('primary', tokens), pressed && styles.pressed]}>
        <Text style={[styles.label, { color: buttonColors('primary', tokens).text }]}>{t(nudge.actionLabel)}</Text>
      </Pressable>
      <Pressable testID={`${testID}-dismiss`} accessibilityRole="button" onPress={onDismiss}
        style={({ pressed }) => [styles.button, buttonStyle('secondary', tokens), pressed && styles.pressed]}>
        <Text style={[styles.label, { color: buttonColors('secondary', tokens).text }]}>{t('wellbeing.notNow')}</Text>
      </Pressable>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.radiusLg, padding: spacing.space4, gap: spacing.space3 },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.space3 },
  poof: { width: 52, height: 44 },
  text: { flex: 1, gap: 2 },
  title: { ...typography.sectionTitle },
  body: { ...typography.body, lineHeight: 22 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.space3 },
  button: { minHeight: 44, borderRadius: radius.radiusMd, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.space4 },
  label: { ...typography.body, fontWeight: '700' },
  pressed: { opacity: 0.7 },
});
