import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/AppText';

import { PoofMascot } from '@/components/mascot/PoofMascot';
import type { TranslationKey } from '@/constants/i18n';
import { radius, spacing, typography } from '@/constants/theme';
import { focusDuration } from '@/lib/focusInsights';
import type { FocusSuggestion } from '@/lib/focusInsights';
import type { FocusReflection } from '@/lib/focusStorage';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

// Poof's row on the Focus screen (`FocusCompanion`) was removed on 2026-12-06 (owner decision); this file keeps the
// reflection card and the suggestion text and card used by Focus insights (which still shows Poof).
const REFLECTIONS: { value: FocusReflection; key: TranslationKey }[] = [
  { value: 'great', key: 'focus.reflectGreat' }, { value: 'okay', key: 'focus.reflectOkay' },
  { value: 'struggled', key: 'focus.reflectStruggled' }, { value: 'tired', key: 'focus.reflectTired' },
];

/** The sentence for one suggestion, from recorded facts only (durations rounded down). */
export function useSuggestionText() {
  const { t } = useI18n();
  const duration = (seconds: number) => {
    const { hours, minutes } = focusDuration(seconds);
    return hours ? t('focus.durationHM', { hours, minutes }) : t('focus.durationM', { minutes });
  };
  return (suggestion: FocusSuggestion): string => {
    switch (suggestion.kind) {
      // A long title is shortened so the line stays a few lines long on a narrow phone.
      case 'dueSoon': return t(suggestion.when === 'today' ? 'focus.suggestDueToday' : 'focus.suggestDueTomorrow', { title: suggestion.title.length > 48 ? `${suggestion.title.slice(0, 47).trimEnd()}…` : suggestion.title });
      case 'goalReached': return t(suggestion.period === 'day' ? 'focus.suggestGoalReachedDay' : 'focus.suggestGoalReachedWeek');
      case 'goalNear': return t(suggestion.period === 'day' ? 'focus.suggestGoalNearDay' : 'focus.suggestGoalNearWeek', { left: duration(suggestion.leftSeconds) });
      case 'todayMilestone': return t('focus.suggestToday', { duration: duration(suggestion.seconds) });
      case 'subjectGap': return t('focus.suggestSubjectGap', { subject: suggestion.subject });
      case 'starter': return t('focus.suggestStarter');
    }
  };
}

/**
 * The optional question after a completed round. It never blocks the timer or the save: the round is already kept,
 * and answering or skipping only closes the card. One answer per round; it stays private and is never interpreted.
 */
export function FocusReflectionCard({ answered, onAnswer, onSkip }: { answered: boolean; onAnswer: (value: FocusReflection) => void; onSkip: () => void }) {
  const { tokens } = useAppearance();
  const { t } = useI18n();
  return <View testID="focus-reflection" style={[styles.reflection, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
    {answered ? <View style={styles.thanks}>
      <Ionicons name="checkmark-circle" size={18} color={tokens.brandCyan} />
      <Text accessibilityRole="alert" style={[styles.message, { color: tokens.cardText }]}>{t('focus.reflectThanks')}</Text>
    </View> : <>
      <View style={styles.reflectionHeader}>
        <Text accessibilityRole="header" style={[styles.reflectionTitle, { color: tokens.cardText }]}>{t('focus.reflectTitle')}</Text>
        <Pressable testID="focus-reflection-skip" accessibilityRole="button" onPress={onSkip} style={styles.action}>
          <Text style={[styles.actionText, { color: tokens.brandCyan }]}>{t('focus.reflectSkip')}</Text>
        </Pressable>
      </View>
      <View style={styles.choices}>
        {REFLECTIONS.map((item) => <Pressable key={item.value} testID={`focus-reflect-${item.value}`} accessibilityRole="button" onPress={() => onAnswer(item.value)}
          style={({ pressed }) => [styles.choice, { backgroundColor: tokens.cardElevated, borderColor: tokens.border }, pressed && styles.pressed]}>
          <Text style={[styles.choiceText, { color: tokens.cardText }]} numberOfLines={1}>{t(item.key)}</Text>
        </Pressable>)}
      </View>
      <Text style={[styles.note, { color: tokens.cardMutedText }]}>{t('focus.reflectNote')}</Text>
    </>}
  </View>;
}

/** Up to three of Poof's suggestions on Focus insights (no actions; the timer lives on Focus). */
export function FocusSuggestionsCard({ suggestions }: { suggestions: FocusSuggestion[] }) {
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const text = useSuggestionText();
  if (!suggestions.length) return null;
  return <View testID="focus-suggestions" style={[styles.reflection, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
    <View style={styles.suggestionsHeader}>
      <PoofMascot testID="focus-suggestions-poof" variant="idle" size={28} interactive={false} label={t('focus.poofLabel')} />
      <Text accessibilityRole="header" style={[styles.reflectionTitle, { color: tokens.cardText }]}>{t('focus.suggestionsTitle')}</Text>
    </View>
    {suggestions.map((suggestion, index) => <View key={`${suggestion.kind}-${index}`} testID="focus-suggestion" style={styles.suggestion}>
      <Ionicons name="sparkles-outline" size={16} color={tokens.brandCyan} style={styles.suggestionIcon} />
      <Text style={[styles.message, { color: tokens.cardText }]}>{text(suggestion)}</Text>
    </View>)}
  </View>;
}

const styles = StyleSheet.create({
  message: { ...typography.body, fontSize: 15, lineHeight: 21, flexShrink: 1 },
  action: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }, actionText: { ...typography.label, fontSize: 14, fontWeight: '700' },
  pressed: { opacity: 0.75 },
  reflection: { borderWidth: 1, borderRadius: radius.radiusMd, padding: spacing.space4, gap: spacing.space3 },
  reflectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.space2 },
  reflectionTitle: { ...typography.body, fontWeight: '700', flexShrink: 1 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.space2 },
  choice: { flexGrow: 1, flexBasis: '22%', minHeight: 44, borderWidth: 1, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.space2 },
  choiceText: { ...typography.label, fontSize: 14 },
  note: { ...typography.label, fontWeight: '400', lineHeight: 18 },
  thanks: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2 },
  suggestionsHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2 },
  suggestion: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.space2 }, suggestionIcon: { marginTop: 3 },
});
