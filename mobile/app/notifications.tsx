import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import type { ComponentProps } from 'react';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/AppText';
import { PrimaryButton } from '@/components/auth/PrimaryButton';
import { TaskPageHeader } from '@/components/planner/TaskPage';
import { ReminderHistorySections } from '@/components/notifications/ReminderHistorySections';
import type { TranslationKey } from '@/constants/i18n';
import { radius, spacing, typography } from '@/constants/theme';
import { useFocusEffect } from '@/hooks/useFocusEffect';
import { useReminderHistory } from '@/hooks/useReminderHistory';
import { openCheckIn } from '@/lib/openCheckIn';
import { formatExpenseDate } from '@/lib/expenseHistory';
import { groupNotifications, seenAfterOpening, unseenNotifications } from '@/lib/notifications';
import type { NotificationItem, NotificationKind, NotificationModule } from '@/lib/notifications';
import { loadNotifications, readSeenNotifications, saveSeenNotifications } from '@/lib/notificationsData';
import { formatTaskDeadline } from '@/lib/tasks';
import { useAuth } from '@/providers/AuthProvider';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

type IconName = ComponentProps<typeof Ionicons>['name'];
type Tone = 'error' | 'warning' | 'accent';
type LoadState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; items: NotificationItem[]; fresh: ReadonlySet<string> };

// Each kind has its own icon as well as its tone, so meaning never rests on colour alone.
const LOOK: Record<NotificationKind, { icon: IconName; tone: Tone }> = {
  taskOverdue: { icon: 'alert-circle-outline', tone: 'error' },
  budgetOver: { icon: 'warning-outline', tone: 'error' },
  subscriptionOverdue: { icon: 'refresh-circle-outline', tone: 'error' },
  subscriptionToday: { icon: 'calendar-outline', tone: 'warning' },
  taskDue: { icon: 'time-outline', tone: 'accent' },
  budgetNear: { icon: 'pie-chart-outline', tone: 'warning' },
  subscriptionSoon: { icon: 'calendar-outline', tone: 'accent' },
  checkIn: { icon: 'heart-outline', tone: 'accent' },
};

// Each section wears its tab's icon and word, so it reads like the tab bar (owner decision 2026-12-06).
const MODULE_LOOK: Record<NotificationModule, { icon: IconName; titleKey: TranslationKey }> = {
  studies: { icon: 'calendar-outline', titleKey: 'tab.planner' },
  finance: { icon: 'wallet-outline', titleKey: 'tab.wallet' },
  wellbeing: { icon: 'heart-outline', titleKey: 'tab.mind' },
};

/** A category with more items than this starts folded, so a long one never pushes the others off the page (2026-12-25). */
const FOLD_ABOVE = 3;

/**
 * The notifications inbox (2026-12-06), opened from the bell on Home: the one home for alerts. **Now** lists what
 * needs attention, grouped by module (Studies, Finance, Wellbeing; most urgent first inside each; each group folds); **Scheduled** shows
 * the task reminders the phone will deliver (the same Reminder history as /reminders). Items are worked out on the
 * device from the student's tasks, subscriptions, budgets and today's check-ins; opening the inbox marks them seen.
 */
export default function NotificationsScreen() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const { tokens } = useAppearance();
  const { language, t } = useI18n();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const request = useRef(0);
  const [view, setView] = useState<'now' | 'scheduled'>('now');
  // Categories the student folded or opened on this visit; the rest follow FOLD_ABOVE.
  const [opened, setOpened] = useState<Partial<Record<NotificationModule, boolean>>>({});
  const reminders = useReminderHistory(userId);

  const load = useCallback(async (pull = false) => {
    const version = ++request.current;
    // Coming back from an item keeps the list (and the place in it) while it is read again.
    if (pull) setRefreshing(true); else setState((current) => current.status === 'ready' ? current : { status: 'loading' });
    try {
      if (!userId) throw new Error('No session');
      const [items, seen] = await Promise.all([loadNotifications(userId), readSeenNotifications(userId)]);
      if (version !== request.current) return;
      // "New" marks what was unseen when the inbox opened; from now on these count as seen.
      setState({ status: 'ready', items, fresh: new Set(unseenNotifications(items, seen).map((item) => item.id)) });
      await saveSeenNotifications(userId, seenAfterOpening(items));
    } catch {
      if (version === request.current) setState({ status: 'error' });
    } finally {
      if (version === request.current) setRefreshing(false);
    }
  }, [userId]);

  useFocusEffect(useCallback(() => {
    void load();
    return () => { ++request.current; };
  }, [load]));

  const tone = (value: Tone) => value === 'error' ? tokens.cardErrorText : value === 'warning' ? tokens.cardWarningText : tokens.brandCyan;

  const copy = (item: NotificationItem): { title: string; detail: string } => {
    const name = item.name ?? '';
    const period = item.budget?.period === 'weekly' ? 'Weekly' : 'Monthly';
    switch (item.kind) {
      case 'taskOverdue': return { title: t('notifications.taskOverdue', { name }), detail: t('notifications.taskWhen', { time: formatTaskDeadline(item.date!, language) }) };
      case 'taskDue': return { title: t('notifications.taskDue', { name }), detail: t('notifications.taskWhen', { time: formatTaskDeadline(item.date!, language) }) };
      case 'budgetOver': return { title: t(`notifications.budgetOver${period}`), detail: t('notifications.budgetUsed', { percent: item.budget!.percent }) };
      case 'budgetNear': return { title: t(`notifications.budgetNear${period}`), detail: t('notifications.budgetUsed', { percent: item.budget!.percent }) };
      case 'subscriptionOverdue': return { title: t('notifications.subscriptionOverdue', { name }), detail: t('notifications.subscriptionWhen', { date: formatExpenseDate(item.date!, language) }) };
      case 'subscriptionToday': return { title: t('notifications.subscriptionToday', { name }), detail: t('notifications.subscriptionWhen', { date: formatExpenseDate(item.date!, language) }) };
      case 'subscriptionSoon': return { title: t('notifications.subscriptionSoon', { name }), detail: t('notifications.subscriptionWhen', { date: formatExpenseDate(item.date!, language) }) };
      case 'checkIn': return { title: t('wellbeing.invite.title'), detail: t('notifications.checkInHint') };
    }
  };

  const openItem = (item: NotificationItem) => {
    if (item.taskId) router.push({ pathname: '/task-detail', params: { id: item.taskId } });
    else if (item.kind === 'budgetOver' || item.kind === 'budgetNear') router.navigate('/(tabs)/wallet');
    else if (item.kind === 'checkIn') openCheckIn();
    else router.push('/subscriptions');
  };

  const card = [styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }];

  return <ScrollView style={{ backgroundColor: tokens.screenBackground }}
    contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.space4, paddingBottom: insets.bottom + spacing.space8 }]}
    refreshControl={<RefreshControl refreshing={view === 'now' ? refreshing : reminders.refreshing} onRefresh={() => { void (view === 'now' ? load(true) : reminders.load(true)); }} tintColor={tokens.brandCyan} colors={[tokens.brandBlue]} />}>
    <TaskPageHeader titleKey="notifications.title" />
    <View accessibilityRole="tablist" style={[styles.switch, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
      {(['now', 'scheduled'] as const).map((choice) => {
        const selected = view === choice;
        return <Pressable key={choice} testID={`notifications-view-${choice}`} accessibilityRole="tab" accessibilityState={{ selected }} aria-selected={selected} onPress={() => setView(choice)}
          style={({ pressed }) => [styles.switchOption, selected && { backgroundColor: tokens.cardElevated }, pressed && styles.pressed]}>
          <Text style={[styles.switchText, { color: selected ? tokens.cardText : tokens.cardMutedText }]}>{t(choice === 'now' ? 'notifications.viewNow' : 'notifications.viewScheduled')}</Text>
        </Pressable>;
      })}
    </View>

    {view === 'scheduled' && <ReminderHistorySections state={reminders.state} onRetry={() => { void reminders.load(); }} />}
    {view === 'now' && <>

    {state.status === 'loading' && <View style={card}><ActivityIndicator color={tokens.brandCyan} /><Text style={[styles.muted, { color: tokens.cardMutedText }]}>{t('notifications.loading')}</Text></View>}
    {state.status === 'error' && <View style={card}>
      <Text style={[styles.muted, { color: tokens.cardText }]} accessibilityRole="alert">{t('notifications.loadError')}</Text>
      <PrimaryButton onPress={() => { void load(); }}>{t('notifications.retry')}</PrimaryButton>
    </View>}

    {state.status === 'ready' && state.items.length === 0 && <View testID="notifications-empty" style={[card, styles.empty]}>
      <View style={[styles.emptyIcon, { backgroundColor: tokens.cardElevated }]}><Ionicons name="checkmark-done-outline" size={26} color={tokens.brandCyan} /></View>
      <Text style={[styles.emptyTitle, { color: tokens.cardText }]}>{t('notifications.empty')}</Text>
      <Text style={[styles.muted, styles.center, { color: tokens.cardMutedText }]}>{t('notifications.emptyHint')}</Text>
    </View>}

    {state.status === 'ready' && state.items.length > 0 && <View testID="notifications-list" style={styles.groups}>
      {groupNotifications(state.items).map((group) => {
        const name = t(MODULE_LOOK[group.module].titleKey);
        const open = opened[group.module] ?? group.items.length <= FOLD_ABOVE;
        const fresh = group.items.filter((item) => state.fresh.has(item.id)).length;
        const newLabel = fresh > 0 ? t('notifications.newCount', { count: fresh }) : null;
        const urgent = copy(group.items[0]).title;
        return <View key={group.module} testID={`notifications-section-${group.module}`} style={[styles.section, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
          {/* The header folds its list. While folded it still says how many are new and names the most urgent one. */}
          <Pressable testID={`notifications-toggle-${group.module}`} accessibilityRole="button" accessibilityLabel={[`${name}, ${group.items.length}`, newLabel, open ? null : urgent].filter(Boolean).join('. ')}
            accessibilityState={{ expanded: open }} aria-expanded={open} onPress={() => setOpened((current) => ({ ...current, [group.module]: !open }))}
            style={({ pressed }) => [styles.sectionHead, pressed && styles.pressed]}>
            <Ionicons name={MODULE_LOOK[group.module].icon} size={22} color={tokens.brandCyan} />
            <View style={styles.itemCopy}>
              <Text style={[styles.sectionTitle, { color: tokens.cardText }]}>{name} · {group.items.length}</Text>
              {!open && <Text style={[styles.meta, { color: tokens.cardMutedText }]} numberOfLines={1}>{urgent}</Text>}
            </View>
            {newLabel && !open && <View style={[styles.newBadge, { backgroundColor: tokens.cardElevated }]}><Text style={[styles.newText, { color: tokens.brandCyan }]}>{newLabel}</Text></View>}
            <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={tokens.cardMutedText} />
          </Pressable>
          {open && group.items.map((item) => {
            const { title, detail } = copy(item);
            const isNew = state.fresh.has(item.id);
            const look = LOOK[item.kind];
            return <Pressable key={item.id} testID={`notification-${item.kind}`} accessibilityRole="button"
              accessibilityLabel={`${isNew ? `${t('notifications.new')}. ` : ''}${title}${/[.?!]$/.test(title) ? '' : '.'} ${detail}`} onPress={() => openItem(item)}
              style={({ pressed }) => [styles.item, { borderTopColor: tokens.border }, pressed && styles.pressed]}>
              <View style={[styles.iconWrap, { backgroundColor: tokens.cardElevated }]}><Ionicons name={look.icon} size={20} color={tone(look.tone)} /></View>
              <View style={styles.itemCopy}>
                <Text style={[styles.itemTitle, { color: tokens.cardText }]} numberOfLines={2}>{title}</Text>
                <Text style={[styles.meta, { color: tokens.cardMutedText }]} numberOfLines={2}>{detail}</Text>
              </View>
              {isNew && <View style={[styles.newBadge, { backgroundColor: tokens.cardElevated }]}><Text style={[styles.newText, { color: tokens.brandCyan }]}>{t('notifications.new')}</Text></View>}
              <Ionicons name="chevron-forward" size={20} color={tokens.cardMutedText} />
            </Pressable>;
          })}
        </View>;
      })}
    </View>}
    </>}
  </ScrollView>;
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 568, alignSelf: 'center', paddingHorizontal: spacing.space6, gap: spacing.space4 },
  card: { borderRadius: radius.radiusLg, borderWidth: 1, padding: spacing.space5, gap: spacing.space4 },
  muted: { ...typography.body, lineHeight: 22 },
  center: { textAlign: 'center' },
  empty: { alignItems: 'center', gap: spacing.space3 },
  emptyIcon: { width: 52, height: 52, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { ...typography.sectionTitle, textAlign: 'center' },
  groups: { gap: spacing.space3 },
  section: { borderRadius: radius.radiusLg, borderWidth: 1, overflow: 'hidden' },
  sectionHead: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: spacing.space3, paddingHorizontal: spacing.space4, paddingVertical: spacing.space3 },
  sectionTitle: { ...typography.body, fontWeight: '700' },
  switch: { flexDirection: 'row', borderWidth: 1, borderRadius: radius.radiusFull, padding: 4, alignSelf: 'flex-start' },
  switchOption: { minHeight: 40, minWidth: 104, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.space4 },
  switchText: { ...typography.body, fontSize: 15, fontWeight: '600' },
  item: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: spacing.space4, paddingVertical: spacing.space3, flexDirection: 'row', alignItems: 'center', gap: spacing.space3, minHeight: 68 },
  pressed: { opacity: 0.85 },
  iconWrap: { width: 40, height: 40, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center' },
  itemCopy: { flex: 1, gap: 2 },
  itemTitle: { ...typography.body, fontWeight: '600' },
  meta: { ...typography.label, lineHeight: 18 },
  newBadge: { borderRadius: radius.radiusFull, paddingHorizontal: spacing.space2, paddingVertical: 2 },
  newText: { ...typography.label, fontWeight: '700' },
});
