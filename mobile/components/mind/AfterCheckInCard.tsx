import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import { buttonColors, buttonStyle } from '@/components/AppButton';
import { Text } from '@/components/AppText';

import { radius, spacing, typography } from '@/constants/theme';
import type { CheckInLevels } from '@/lib/wellbeing';
import { checkInFollowUp } from '@/lib/wellbeing';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

/**
 * Wellbeing Phase 3 (SRS-FR-1103), shown inside the check-in card right after a save (Wellbeing polish 2026-12-07):
 * "Checked in at 9:12", the optional breathing invite and two tips, then "Check in again". It never blocks anything,
 * and it lives only in screen state.
 */
export function AfterCheckInCard({ levels, time, onBreathe, onAgain }: { levels: CheckInLevels; time: string; onBreathe: () => void; onAgain: () => void }) {
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const followUp = checkInFollowUp(levels);
  return (
    <View testID="mind-after-checkin" style={styles.panel}>
      <View style={styles.done}>
        <View style={[styles.badge, { backgroundColor: tokens.successText }]}><Ionicons name="checkmark" size={16} color={tokens.actionInk} /></View>
        <Text testID="mind-checked-in" style={[styles.doneText, { color: tokens.cardText }]}>{t('mind.checkedInAt', { time })}</Text>
      </View>
      {followUp.breathing && <View style={[styles.breathe, { backgroundColor: tokens.cardElevated }]}>
        <Text style={[styles.breatheTitle, { color: tokens.cardText }]}>{t('wellbeing.after.breatheTitle')}</Text>
        <Pressable testID="mind-after-breathe" accessibilityRole="button" accessibilityLabel={t('wellbeing.after.breatheA11y')} onPress={onBreathe}
          style={({ pressed }) => [styles.start, buttonStyle('primary', tokens), pressed && styles.pressed]}>
          <Ionicons name="leaf-outline" size={16} color={buttonColors('primary', tokens).text} />
          <Text style={[styles.startText, { color: buttonColors('primary', tokens).text }]}>{t('wellbeing.breathe.start')}</Text>
        </Pressable>
      </View>}
      <View style={styles.tips}>
        {followUp.tips.map((key) => <View key={key} style={styles.tip}>
          <Ionicons name="sparkles-outline" size={18} color={tokens.pageAccent} />
          <Text style={[styles.tipText, { color: tokens.cardText }]}>{t(key)}</Text>
        </View>)}
      </View>
      <Pressable testID="mind-checkin-again" accessibilityRole="button" onPress={onAgain}
        style={({ pressed }) => [styles.again, buttonStyle('secondary', tokens), pressed && styles.pressed]}>
        <Ionicons name="add" size={18} color={buttonColors('secondary', tokens).text} />
        <Text style={[styles.startText, { color: buttonColors('secondary', tokens).text }]}>{t('mind.checkInAgain')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: spacing.space4 },
  done: { flexDirection: 'row', alignItems: 'center', gap: spacing.space3 },
  badge: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  doneText: { ...typography.sectionTitle, flex: 1 },
  breathe: { flexDirection: 'row', alignItems: 'center', gap: spacing.space3, borderRadius: radius.radiusMd, padding: spacing.space3 },
  breatheTitle: { ...typography.body, fontWeight: '600', flex: 1 },
  start: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.space2, paddingHorizontal: spacing.space4 },
  startText: { ...typography.body, fontWeight: '700' },
  tips: { gap: spacing.space3 },
  tip: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.space3 },
  tipText: { ...typography.body, flex: 1, lineHeight: 22 },
  again: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.space2, paddingHorizontal: spacing.space4 },
  pressed: { opacity: 0.7 },
});
