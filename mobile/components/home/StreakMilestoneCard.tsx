import { Pressable, StyleSheet, View } from 'react-native';

import { buttonColors, buttonStyle } from '@/components/AppButton';
import { Text } from '@/components/AppText';
import { PoofMascot } from '@/components/mascot/PoofMascot';
import { radius, spacing, typography } from '@/constants/theme';
import type { StreakCelebration } from '@/hooks/useStreak';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

/**
 * Shown once on Home on the day a streak goal is reached: Poof celebrates (its usual celebrate pose; still under
 * Reduce Motion). When the goal unlocked a sample voucher (3, 7, 14, 30 or 100 days, 2026-12-25) the card names it and opens
 * Rewards; a repeated 7, 30 or 100-day run (2026-12-06) opens the streak page instead, as its voucher is already there.
 */
export function StreakMilestoneCard({ milestone, onOpen, onClose }: { milestone: StreakCelebration; onOpen: () => void; onClose: () => void }) {
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const { days, voucher } = milestone;
  const body = voucher ? t('streak.voucherBody', { voucher: t(`rewards.voucher.${voucher}.title`) }) : t('streak.milestoneBody');
  return (
    <View testID="home-streak-milestone" style={[styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
      <View style={styles.top}>
        <PoofMascot variant="celebrate" size={56} interactive={false} testID="home-streak-poof" label={t('streak.milestoneBody')} />
        <View style={styles.text}>
          <Text style={[styles.title, { color: tokens.cardText }]} accessibilityRole="header">{t('streak.milestoneTitle', { count: days })}</Text>
          <Text style={[styles.body, { color: tokens.cardMutedText }]}>{body}</Text>
        </View>
      </View>
      <View style={styles.actions}>
        <Pressable testID="home-streak-milestone-open" accessibilityRole="button" onPress={onOpen} style={({ pressed }) => [styles.button, buttonStyle('primary', tokens), pressed && styles.pressed]}>
          <Text style={[styles.label, { color: buttonColors('primary', tokens).text }]}>{t(voucher ? 'streak.voucherOpen' : 'streak.milestoneOpen')}</Text>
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
