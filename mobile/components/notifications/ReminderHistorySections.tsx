import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/AppText';
import { PrimaryButton } from '@/components/auth/PrimaryButton';
import type { TranslationKey } from '@/constants/i18n';
import { radius, spacing, typography } from '@/constants/theme';
import type { ReminderHistoryState } from '@/hooks/useReminderHistory';
import type { ReminderItem } from '@/lib/reminderHistory';
import { reminderLabelKey } from '@/lib/reminderMath';
import { formatTaskDeadline } from '@/lib/tasks';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

/**
 * Upcoming and Past 30 days task reminders, with loading and error states. Shown on /reminders and in the
 * notifications inbox's Scheduled view (2026-12-06), so both read the same.
 */
export function ReminderHistorySections({ state, onRetry }: { state: ReminderHistoryState; onRetry: () => void }) {
  const { tokens } = useAppearance();
  const { language, t } = useI18n();
  const card = [styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }];

  const section = (titleKey: TranslationKey, emptyKey: TranslationKey, items: ReminderItem[], testID: string) => (
    <View testID={testID} style={styles.section}>
      <Text style={[styles.sectionTitle, { color: tokens.screenText }]}>{t(titleKey)}</Text>
      {items.length === 0
        ? <View style={card}><Text style={[styles.muted, { color: tokens.cardMutedText }]}>{t(emptyKey)}</Text></View>
        : items.map((item) => {
          const fireTime = formatTaskDeadline(item.fireAt, language);
          return <Pressable key={item.taskId} accessibilityRole="button" accessibilityLabel={t('reminders.openTask', { title: item.title, time: fireTime })}
            onPress={() => router.push({ pathname: '/task-detail', params: { id: item.taskId } })}
            style={[styles.item, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
            <View style={[styles.iconWrap, { backgroundColor: tokens.cardElevated }]}><Ionicons name="notifications-outline" size={19} color={tokens.brandCyan} /></View>
            <View style={styles.itemCopy}>
              <Text style={[styles.itemTitle, { color: tokens.cardText }]} numberOfLines={2}>{item.title}</Text>
              <Text style={[styles.meta, { color: tokens.cardMutedText }]} numberOfLines={1}>{item.subject}</Text>
              <Text style={[styles.meta, { color: tokens.cardText }]}>{t('reminders.fireAt', { time: fireTime })} · {t(reminderLabelKey(item.offset))}</Text>
              <Text style={[styles.meta, { color: tokens.cardMutedText }]}>{t('reminders.due', { time: formatTaskDeadline(item.deadline, language) })}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={tokens.cardMutedText} />
          </Pressable>;
        })}
    </View>
  );

  if (state.status === 'loading') return <View style={card}><ActivityIndicator color={tokens.brandCyan} /><Text style={[styles.muted, { color: tokens.cardMutedText }]}>{t('reminders.loading')}</Text></View>;
  if (state.status === 'error') return <View style={card}><Text style={[styles.muted, { color: tokens.cardText }]} accessibilityRole="alert">{t('reminders.loadError')}</Text><PrimaryButton onPress={onRetry}>{t('reminders.retry')}</PrimaryButton></View>;
  return <>
    {section('reminders.upcoming', 'reminders.upcomingEmpty', state.history.upcoming, 'reminders-upcoming')}
    {section('reminders.past', 'reminders.pastEmpty', state.history.past, 'reminders-past')}
  </>;
}

const styles = StyleSheet.create({
  section: { gap: spacing.space3, marginBottom: spacing.space6 },
  sectionTitle: { ...typography.sectionTitle },
  card: { borderRadius: radius.radiusLg, borderWidth: 1, padding: spacing.space5, gap: spacing.space4 },
  muted: { ...typography.body, lineHeight: 22 },
  item: { borderRadius: radius.radiusMd, borderWidth: 1, padding: spacing.space4, flexDirection: 'row', alignItems: 'center', gap: spacing.space3, minHeight: 72 },
  iconWrap: { width: 40, height: 40, borderRadius: radius.radiusSm, alignItems: 'center', justifyContent: 'center' },
  itemCopy: { flex: 1, gap: spacing.space1 },
  itemTitle: { ...typography.body, fontWeight: '700' },
  meta: { ...typography.label, lineHeight: 18 },
});
