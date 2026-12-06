import { RefreshControl, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ReminderHistorySections } from '@/components/notifications/ReminderHistorySections';
import { TaskPageHeader } from '@/components/planner/TaskPage';
import { spacing } from '@/constants/theme';
import { useReminderHistory } from '@/hooks/useReminderHistory';
import { useAuth } from '@/providers/AuthProvider';
import { useAppearance } from '@/providers/AppearanceProvider';

/** Reminder history on its own page (kept for links; the notifications inbox shows the same in its Scheduled view). */
export default function RemindersScreen() {
  const { session } = useAuth();
  const { tokens } = useAppearance();
  const insets = useSafeAreaInsets();
  const { state, refreshing, load } = useReminderHistory(session?.user.id);
  return <ScrollView style={{ backgroundColor: tokens.screenBackground }}
    contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.space4, paddingBottom: insets.bottom + spacing.space8 }]}
    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { void load(true); }} tintColor={tokens.brandCyan} colors={[tokens.brandBlue]} />}>
    <TaskPageHeader titleKey="reminders.title" />
    <ReminderHistorySections state={state} onRetry={() => { void load(); }} />
  </ScrollView>;
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 568, alignSelf: 'center', paddingHorizontal: spacing.space6 },
});
