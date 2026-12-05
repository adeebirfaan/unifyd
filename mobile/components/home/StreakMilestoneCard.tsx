import { Pressable, StyleSheet, View } from 'react-native';

import { buttonColors, buttonStyle } from '@/components/AppButton';
import { Text } from '@/components/AppText';
import { PoofMascot } from '@/components/mascot/PoofMascot';
import { radius, spacing, typography } from '@/constants/theme';
import type { StreakMilestone } from '@/lib/streaks';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

/**
 * Shown once on Home on the day a 7, 30 or 100-day streak is reached (2026-12-06): Poof celebrates (its usual
 * celebrate pose; still under Reduce Motion), a short line, See my streak and Close.
 */
export function StreakMilestoneCard({ milestone, onOpen, onClose }: { milestone: StreakMilestone; onOpen: () => void; onClose: () => void }) {
  const { tokens } = useAppearance();
  const { t } = useI18n();
  return (
    <View testID="home-streak-milestone" style={[styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
      <View style={styles.top}>
        <PoofMascot variant="celebrate" size={56} interactive={false} testID="home-streak-poof" label={t('streak.milestoneBody')} />
        <View style={styles.text}>
          <Text style={[styles.title, { color: tokens.cardText }]} accessibilityRole="header">{t('streak.milestoneTitle', { count: milestone })}</Text>
          <Text style={[styles.body, { color: tokens.cardMutedText }]}>{t('streak.milestoneBody')}</Text>
        </View>
      </View>
      <View style={styles.actions}>
        <Pressable testID="home-streak-milestone-open" accessibilityRole="button" onPress={onOpen} style={({ pressed }) => [styles.button, buttonStyle('primary', tokens), pressed && styles.pressed]}>
          <Text style={[styles.label, { color: buttonColors('primary', tokens).text }]}>{t('streak.milestoneOpen')}</Text>
        </Pressable>
        <Pressable testID="home-streak-milestone-close" accessibilityRole="button" onPress={onClose} style={({ pressed }) => [styles.button, buttonStyle('secondary', tokens), pressed && styles.pressed]}>
          <Text style={[styles.label, { color: buttonColors('secondary', tokens).text }]}>{t('streak.milestoneClose')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.radiusLg, padding: spacing.space5, gap: spacing.space4, marginTop: spacing.space4 },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.space4 },
  text: { flex: 1, gap: 2 },
  title: { ...typography.sectionTitle },
  body: { ...typography.label },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.space3 },
  button: { minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.space4 },
  label: { ...typography.body, fontWeight: '700' },
  pressed: { opacity: 0.7 },
});
