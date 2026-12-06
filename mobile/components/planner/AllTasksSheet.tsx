import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { useMemo, useState } from 'react';
import { Animated, Modal, Pressable, RefreshControl, ScrollView, SectionList, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text, TextInput } from '@/components/AppText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TaskRow } from '@/components/planner/TaskRow';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { useSheetDrag } from '@/hooks/useSheetDrag';
import { completedTasks, filterTasks, priorityTasks, taskFilterCounts, taskSubjects } from '@/lib/studiesOverview';
import type { TaskFilter } from '@/lib/studiesOverview';
import type { TaskRecord } from '@/lib/tasks';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

/**
 * Every task in a near-full-height sheet over Studies (no new route), following Wallet's All expenses sheet:
 * the same drag-to-close (`useSheetDrag`), close button, backdrop, Android back, and Reduce Motion behaviour.
 * Two groups from the tasks Planner already loaded: To do in the Priority tasks order, then Completed
 * (most recently completed first). Rows keep opening the task and the complete/reopen action. Pull to refresh
 * reloads, and a failed reload offers a retry instead of an empty list.
 * A search box and chips (2026-12-06, as All expenses): All, Overdue, Today, Next 7 days (each only when it has tasks),
 * then the subjects in use (when there are 2 or more). Both start empty each time the sheet opens.
 */
export function AllTasksSheet({ visible, tasks, state, now, refreshing, busyId, onRefresh, onClose, onOpenTask, onToggle }: {
  visible: boolean; tasks: readonly TaskRecord[]; state: 'loading' | 'ready' | 'error'; now: Date; refreshing: boolean; busyId: string | null;
  onRefresh: () => void; onClose: () => void; onOpenTask: (task: TaskRecord) => void; onToggle: (task: TaskRecord) => void;
}) {
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { opening, offset, reduceMotion, headerHandlers, listHandlers, onListScroll } = useSheetDrag(visible, onClose);
  // Each opening starts with no filter and an empty search: the inner list is keyed by the opening.
  return <Modal visible={visible} transparent animationType={reduceMotion ? 'none' : 'slide'} onRequestClose={onClose}>
    <View style={styles.root}>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: tokens.modalScrim }]} accessibilityLabel={t('studies.closeAll')} onPress={onClose} />
      <Animated.View key={opening} testID="all-tasks-sheet" accessibilityViewIsModal aria-modal
        style={[styles.sheet, { maxHeight: height - insets.top - spacing.space6, backgroundColor: tokens.cardBackground, borderColor: tokens.border, transform: [{ translateY: offset }] }]}>
        <SheetBody tasks={tasks} state={state} now={now} refreshing={refreshing} busyId={busyId} onRefresh={onRefresh} onClose={onClose}
          onOpenTask={onOpenTask} onToggle={onToggle} headerHandlers={headerHandlers} listHandlers={listHandlers} onListScroll={onListScroll} bottom={insets.bottom} />
      </Animated.View>
    </View>
  </Modal>;
}

type Handlers = ReturnType<typeof useSheetDrag>['headerHandlers'];
function SheetBody({ tasks, state, now, refreshing, busyId, onRefresh, onClose, onOpenTask, onToggle, headerHandlers, listHandlers, onListScroll, bottom }: {
  tasks: readonly TaskRecord[]; state: 'loading' | 'ready' | 'error'; now: Date; refreshing: boolean; busyId: string | null;
  onRefresh: () => void; onClose: () => void; onOpenTask: (task: TaskRecord) => void; onToggle: (task: TaskRecord) => void;
  headerHandlers: Handlers; listHandlers: ReturnType<typeof useSheetDrag>['listHandlers']; onListScroll: ReturnType<typeof useSheetDrag>['onListScroll']; bottom: number;
}) {
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const [filter, setFilter] = useState<TaskFilter>({ kind: 'all' });
  const [query, setQuery] = useState('');
  const searching = query.trim().length > 0;
  const counts = useMemo(() => taskFilterCounts(tasks, now), [tasks, now]);
  const subjects = useMemo(() => taskSubjects(tasks), [tasks]);
  const shown = useMemo(() => filterTasks(tasks, filter, query, now), [tasks, filter, query, now]);
  const sections = useMemo(() => {
    const open = priorityTasks(shown, now);
    const done = completedTasks(shown);
    return [
      ...(open.length ? [{ key: 'open', title: t('studies.toDo', { count: open.length }), data: open }] : []),
      ...(done.length ? [{ key: 'done', title: t('studies.completedSection', { count: done.length }), data: done }] : []),
    ];
  }, [shown, now, t]);
  const count = shown.length;
  const same = (a: TaskFilter, b: TaskFilter) => a.kind === b.kind && (a.kind !== 'subject' || (b.kind === 'subject' && a.subject === b.subject));
  const chip = (id: string, value: TaskFilter, label: string, icon?: ComponentProps<typeof Ionicons>['name'], badge?: number) => {
    const selected = same(filter, value);
    const text = selected ? colors.white : tokens.cardText;
    return <Pressable key={id} testID={`all-tasks-filter-${id}`} accessibilityRole="radio" aria-checked={selected} accessibilityState={{ selected }}
      accessibilityLabel={badge === undefined ? label : `${label}, ${badge}`} onPress={() => setFilter(value)}
      style={({ pressed }) => [styles.chip, { backgroundColor: selected ? tokens.brandBlue : tokens.cardElevated, borderColor: selected ? tokens.brandBlue : tokens.border }, pressed && styles.pressed]}>
      {icon && <Ionicons name={icon} size={14} color={text} />}
      <Text numberOfLines={1} style={[styles.chipText, { color: text }]}>{label}</Text>
      {badge !== undefined && <Text style={[styles.chipCount, { color: text }]}>{badge}</Text>}
    </Pressable>;
  };
  const anyChips = counts.overdue || counts.today || counts.week || subjects.length > 1;
  return <>
        <View testID="all-tasks-drag" {...headerHandlers} style={styles.top}>
          <View style={[styles.handle, { backgroundColor: tokens.border }]} />
          <View style={styles.headerRow}>
            <View style={styles.headerCopy}>
              <Text accessibilityRole="header" style={[styles.title, { color: tokens.cardText }]}>{t('studies.allTasks')}</Text>
              <Text testID="all-tasks-count" style={[styles.subtitle, { color: tokens.cardMutedText }]}>{count === 1 ? t('studies.tasksOne') : t('studies.tasksMany', { count })}</Text>
            </View>
            <Pressable testID="all-tasks-close" accessibilityRole="button" accessibilityLabel={t('studies.closeAll')} onPress={onClose}
              style={({ pressed }) => [styles.close, { backgroundColor: tokens.cardElevated, borderColor: tokens.border }, pressed && styles.pressed]}>
              <Ionicons name="close" size={22} color={tokens.cardText} />
            </Pressable>
          </View>
          {tasks.length > 0 && <View style={[styles.search, { backgroundColor: tokens.cardElevated, borderColor: tokens.border }]}>
            <Ionicons name="search" size={18} color={tokens.cardMutedText} />
            <TextInput testID="all-tasks-search" value={query} onChangeText={setQuery} placeholder={t('studies.searchPlaceholder')} placeholderTextColor={tokens.cardMutedText}
              accessibilityLabel={t('studies.searchLabel')} returnKeyType="search" autoCorrect={false} autoCapitalize="none" selectionColor={tokens.brandCyan}
              style={[styles.searchInput, { color: tokens.cardText }]} />
            {searching && <Pressable testID="all-tasks-search-clear" accessibilityRole="button" accessibilityLabel={t('wallet.searchClear')} hitSlop={8} onPress={() => setQuery('')} style={styles.clear}>
              <Ionicons name="close-circle" size={18} color={tokens.cardMutedText} />
            </Pressable>}
          </View>}
          {anyChips ? <ScrollView horizontal showsHorizontalScrollIndicator={false} role="radiogroup" accessibilityLabel={t('studies.filterLabel')} contentContainerStyle={styles.chips}>
            {chip('all', { kind: 'all' }, t('wallet.filterAll'))}
            {counts.overdue > 0 && chip('overdue', { kind: 'overdue' }, t('task.overdue'), 'alert-circle-outline', counts.overdue)}
            {counts.today > 0 && chip('today', { kind: 'today' }, t('studies.dueToday'), 'today-outline', counts.today)}
            {counts.week > 0 && chip('week', { kind: 'week' }, t('studies.nextSevenDays'), 'calendar-outline', counts.week)}
            {subjects.length > 1 && subjects.map((subject, index) => chip(`subject-${index}`, { kind: 'subject', subject }, subject))}
          </ScrollView> : null}
        </View>
        <View {...listHandlers} style={styles.listWrap}>
          <SectionList
            sections={sections}
            keyExtractor={(task) => task.id}
            stickySectionHeadersEnabled
            renderSectionHeader={({ section }) => <Text accessibilityRole="header" style={[styles.section, { color: tokens.cardMutedText, backgroundColor: tokens.cardBackground }]}>{section.title}</Text>}
            renderItem={({ item, index, section }) => <TaskRow task={item} now={now} first={index === 0} last={index === section.data.length - 1}
              busy={busyId === item.id} disabled={!!busyId} onOpen={() => onOpenTask(item)} onToggle={() => onToggle(item)} />}
            ListEmptyComponent={<View style={styles.empty}>
              {state === 'error' ? <>
                <Text style={[styles.emptyText, { color: tokens.cardText }]} accessibilityRole="alert">{t('task.loadError')}</Text>
                <Pressable accessibilityRole="button" onPress={onRefresh} style={styles.retry}><Text style={[styles.retryText, { color: tokens.brandCyan }]}>{t('task.retry')}</Text></Pressable>
              </> : <Text testID="all-tasks-empty" style={[styles.emptyText, { color: tokens.cardMutedText }]}>{state === 'loading' ? t('task.loading')
                : searching ? t('studies.searchEmpty', { query: query.trim() }) : filter.kind !== 'all' ? t('studies.filterEmpty') : t('studies.noTasksYet')}</Text>}
            </View>}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={tokens.brandCyan} colors={[tokens.brandBlue]} />}
            style={styles.list}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerStyle={{ paddingHorizontal: spacing.space4, paddingBottom: Math.max(bottom, spacing.space4) + spacing.space4 }}
            initialNumToRender={20}
            scrollEventThrottle={16}
            onScroll={onListScroll}
          />
        </View>
  </>;
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  sheet: { width: '100%', maxWidth: 568, alignSelf: 'center', flexShrink: 1, borderTopLeftRadius: radius.radiusLg, borderTopRightRadius: radius.radiusLg, borderWidth: 1, borderBottomWidth: 0, overflow: 'hidden' },
  top: { paddingHorizontal: spacing.space5, paddingTop: spacing.space3, paddingBottom: spacing.space3, gap: spacing.space3 },
  handle: { width: 40, height: 4, borderRadius: radius.radiusFull, alignSelf: 'center' },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space3 },
  headerCopy: { flex: 1, gap: 2 },
  title: { ...typography.sectionTitle }, subtitle: { ...typography.label },
  close: { width: 44, height: 44, borderRadius: radius.radiusFull, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.75 },
  section: { ...typography.label, fontWeight: '700', letterSpacing: 1, paddingTop: spacing.space4, paddingBottom: spacing.space2 },
  empty: { paddingVertical: spacing.space6, gap: spacing.space3, alignItems: 'flex-start' },
  emptyText: { ...typography.body, lineHeight: 22 },
  retry: { minHeight: 44, justifyContent: 'center' }, retryText: { ...typography.body, fontWeight: '600' },
  listWrap: { flexShrink: 1 }, list: { flexGrow: 0 },
  search: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.space2, borderWidth: 1, borderRadius: radius.radiusFull, paddingHorizontal: spacing.space3 },
  searchInput: { ...typography.body, flex: 1, minWidth: 0, minHeight: 42, paddingVertical: 0 },
  clear: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  chips: { gap: spacing.space2, paddingRight: spacing.space2 },
  chip: { minHeight: 36, maxWidth: 220, flexDirection: 'row', alignItems: 'center', gap: spacing.space1, borderWidth: 1, borderRadius: radius.radiusFull, paddingHorizontal: spacing.space3 },
  chipText: { ...typography.label, fontWeight: '600', flexShrink: 1 }, chipCount: { ...typography.label, fontWeight: '700', opacity: 0.85 },
});
