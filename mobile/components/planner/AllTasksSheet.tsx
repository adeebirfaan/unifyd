import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useMemo, useState } from 'react';
import { Animated, Keyboard, Modal, Pressable, RefreshControl, SectionList, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text, TextInput } from '@/components/AppText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FinanceToast } from '@/components/finance/FinanceToast';
import type { ToastMessage } from '@/components/finance/FinanceToast';
import { bucketLabelKey, TaskFilterPanel } from '@/components/planner/TaskFilterPanel';
import { TaskRow } from '@/components/planner/TaskRow';
import { radius, spacing, typography } from '@/constants/theme';
import { useSheetDrag } from '@/hooks/useSheetDrag';
import { filterTasks, NO_TASK_FILTER, taskGroups, taskSubjects } from '@/lib/studiesOverview';
import type { TaskBucket, TaskFilter } from '@/lib/studiesOverview';
import type { TaskRecord } from '@/lib/tasks';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

/**
 * Every task in a near-full-height sheet over Studies (no new route), following Wallet's All expenses sheet:
 * one fixed height, so filtering never resizes it and the list scrolls inside, plus
 * the same drag-to-close (`useSheetDrag`), close button, backdrop, Android back, and Reduce Motion behaviour.
 * Groups by due time from the tasks Planner already loaded (`taskGroups`, 2026-12-23): Overdue, Due today, Next 7 days,
 * Later, Completed. A heading folds its group; Later and Completed start folded. Rows keep opening the task and the complete/reopen action. Pull to refresh
 * reloads, and a failed reload offers a retry instead of an empty list.
 * A search box and a filter button (`TaskFilterPanel`: due and subject together). Active filters show as removable tags.
 * While searching or filtering every group is open, so a match is never hidden. All of it resets when the sheet opens again.
 */
export function AllTasksSheet({ visible, tasks, state, now, refreshing, busyId, onRefresh, onClose, onOpenTask, onToggle, toast, onToastDone }: {
  visible: boolean; tasks: readonly TaskRecord[]; state: 'loading' | 'ready' | 'error'; now: Date; refreshing: boolean; busyId: string | null;
  onRefresh: () => void; onClose: () => void; onOpenTask: (task: TaskRecord) => void; onToggle: (task: TaskRecord) => void;
  toast: ToastMessage | null; onToastDone: () => void;
}) {
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  // Held here so Android back (and Escape) closes the filter panel before the sheet.
  const [filterOpen, setFilterOpen] = useState(false);
  const close = useCallback(() => { setFilterOpen(false); onClose(); }, [onClose]);
  const { opening, offset, reduceMotion, headerHandlers, listHandlers, onListScroll } = useSheetDrag(visible, close);
  // Each opening starts with no filter and an empty search: the inner list is keyed by the opening.
  return <Modal visible={visible} transparent animationType={reduceMotion ? 'none' : 'slide'} onRequestClose={filterOpen ? () => setFilterOpen(false) : close}>
    <View style={styles.root}>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: tokens.modalScrim }]} accessibilityLabel={t('studies.closeAll')} onPress={close} />
      <Animated.View key={opening} testID="all-tasks-sheet" accessibilityViewIsModal aria-modal
        style={[styles.sheet, { height: height - insets.top - spacing.space6, backgroundColor: tokens.cardBackground, borderColor: tokens.border, transform: [{ translateY: offset }] }]}>
        <SheetBody tasks={tasks} state={state} now={now} refreshing={refreshing} busyId={busyId} onRefresh={onRefresh} onClose={close} filterOpen={filterOpen} onFilterOpen={setFilterOpen}
          onOpenTask={onOpenTask} onToggle={onToggle} headerHandlers={headerHandlers} listHandlers={listHandlers} onListScroll={onListScroll} bottom={insets.bottom} />
      </Animated.View>
      {/* The page's own pill would sit behind this sheet. */}
      <FinanceToast testID="studies-toast" toast={toast} onDone={onToastDone} />
    </View>
  </Modal>;
}

type Handlers = ReturnType<typeof useSheetDrag>['headerHandlers'];
function SheetBody({ tasks, state, now, refreshing, busyId, onRefresh, onClose, filterOpen, onFilterOpen, onOpenTask, onToggle, headerHandlers, listHandlers, onListScroll, bottom }: {
  tasks: readonly TaskRecord[]; state: 'loading' | 'ready' | 'error'; now: Date; refreshing: boolean; busyId: string | null;
  onRefresh: () => void; onClose: () => void; onOpenTask: (task: TaskRecord) => void; onToggle: (task: TaskRecord) => void;
  filterOpen: boolean; onFilterOpen: (open: boolean) => void; headerHandlers: Handlers; listHandlers: ReturnType<typeof useSheetDrag>['listHandlers']; onListScroll: ReturnType<typeof useSheetDrag>['onListScroll']; bottom: number;
}) {
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const [filter, setFilter] = useState<TaskFilter>(NO_TASK_FILTER);
  // Only the groups the student has folded or opened themselves; the rest follow `defaultOpen`.
  const [folds, setFolds] = useState<Partial<Record<TaskBucket, boolean>>>({});
  const [query, setQuery] = useState('');
  const searching = query.trim().length > 0;
  const filtering = filter.due !== null || filter.subject !== null;
  const narrowed = searching || filtering;
  const subjects = useMemo(() => { const used = taskSubjects(tasks); return used.length > 1 ? used : []; }, [tasks]);
  const buckets = useMemo(() => { const used = taskGroups(tasks, now).map((group) => group.key); return used.length > 1 ? used : []; }, [tasks, now]);
  // The button stays while a filter is on, even if its last task was just completed, so it can be cleared.
  const canFilter = filtering || buckets.length > 0 || subjects.length > 0;
  const tags = [
    ...(filter.due !== null ? [{ id: 'due', label: t(bucketLabelKey[filter.due]), without: { due: null } }] : []),
    ...(filter.subject !== null ? [{ id: 'subject', label: filter.subject, without: { subject: null } }] : []),
  ];
  const shown = useMemo(() => filterTasks(tasks, filter, query, now), [tasks, filter, query, now]);
  const sections = useMemo(() => taskGroups(shown, now).map(({ key, tasks: items, defaultOpen }) => {
    const open = narrowed || (folds[key] ?? defaultOpen);
    return { key, open, title: `${t(bucketLabelKey[key])} (${items.length})`, data: open ? items : [] };
  }), [shown, now, narrowed, folds, t]);
  const count = shown.length;
  // Hidden from screen readers while the filter panel covers it.
  const covered = { 'aria-hidden': filterOpen, importantForAccessibility: filterOpen ? 'no-hide-descendants' : 'auto' } as const;
  return <>
        <View testID="all-tasks-drag" {...covered} {...headerHandlers} style={styles.top}>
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
          {tasks.length > 0 && <View style={styles.searchRow}>
          <View style={[styles.search, { backgroundColor: tokens.cardElevated, borderColor: tokens.border }]}>
            <Ionicons name="search" size={18} color={tokens.cardMutedText} />
            <TextInput testID="all-tasks-search" value={query} onChangeText={setQuery} placeholder={t('studies.searchPlaceholder')} placeholderTextColor={tokens.cardMutedText}
              accessibilityLabel={t('studies.searchLabel')} returnKeyType="search" autoCorrect={false} autoCapitalize="none" selectionColor={tokens.brandCyan}
              style={[styles.searchInput, { color: tokens.cardText }]} />
            {searching && <Pressable testID="all-tasks-search-clear" accessibilityRole="button" accessibilityLabel={t('wallet.searchClear')} hitSlop={8} onPress={() => setQuery('')} style={styles.clear}>
              <Ionicons name="close-circle" size={18} color={tokens.cardMutedText} />
            </Pressable>}
          </View>
          {canFilter && <Pressable testID="all-tasks-filter" accessibilityRole="button" onPress={() => { Keyboard.dismiss(); onFilterOpen(true); }}
            accessibilityLabel={filtering ? `${t('studies.filterOpen')}, ${tags.map((tag) => tag.label).join(', ')}` : t('studies.filterOpen')}
            style={({ pressed }) => [styles.close, { backgroundColor: tokens.cardElevated, borderColor: filtering ? tokens.brandCyan : tokens.border }, pressed && styles.pressed]}>
            <Ionicons name="options-outline" size={20} color={filtering ? tokens.brandCyan : tokens.cardText} />
            {filtering && <View testID="all-tasks-filter-dot" style={[styles.dot, { backgroundColor: tokens.brandBlue, borderColor: tokens.cardBackground }]} />}
          </Pressable>}
          </View>}
          {filtering && <View style={styles.tags}>
            {tags.map((tag) => <Pressable key={tag.id} testID={`all-tasks-tag-${tag.id}`} accessibilityRole="button" accessibilityLabel={t('studies.filterRemove', { name: tag.label })}
              hitSlop={4} onPress={() => setFilter({ ...filter, ...tag.without })}
              style={({ pressed }) => [styles.tag, { backgroundColor: `${tokens.brandBlue}1A` }, pressed && styles.pressed]}>
              <Text numberOfLines={1} style={[styles.tagText, { color: tokens.cardText }]}>{tag.label}</Text>
              <Ionicons name="close" size={16} color={tokens.cardText} />
            </Pressable>)}
          </View>}
        </View>
        <View {...listHandlers} {...covered} style={styles.listWrap}>
          <SectionList
            sections={sections}
            keyExtractor={(task) => task.id}
            stickySectionHeadersEnabled
            renderSectionHeader={({ section }) => <Pressable testID={`all-tasks-group-${section.key}`} accessibilityRole="button" accessibilityLabel={section.title}
              accessibilityState={{ expanded: section.open, disabled: narrowed }} aria-expanded={section.open} disabled={narrowed}
              onPress={() => setFolds((current) => ({ ...current, [section.key]: !section.open }))}
              style={({ pressed }) => [styles.section, { backgroundColor: tokens.cardBackground }, pressed && styles.pressed]}>
              <Text style={[styles.sectionText, { color: section.key === 'overdue' ? tokens.cardErrorText : tokens.cardText }]}>{section.title}</Text>
              {!narrowed && <Ionicons name={section.open ? 'chevron-up' : 'chevron-down'} size={18} color={tokens.cardMutedText} />}
            </Pressable>}
            renderItem={({ item, index, section }) => <TaskRow task={item} now={now} first={index === 0} last={index === section.data.length - 1}
              busy={busyId === item.id} disabled={!!busyId} onOpen={() => onOpenTask(item)} onToggle={() => onToggle(item)} />}
            ListEmptyComponent={<View style={styles.empty}>
              {state === 'error' ? <>
                <Text style={[styles.emptyText, { color: tokens.cardText }]} accessibilityRole="alert">{t('task.loadError')}</Text>
                <Pressable accessibilityRole="button" onPress={onRefresh} style={styles.retry}><Text style={[styles.retryText, { color: tokens.brandCyan }]}>{t('task.retry')}</Text></Pressable>
              </> : <Text testID="all-tasks-empty" style={[styles.emptyText, { color: tokens.cardMutedText }]}>{state === 'loading' ? t('task.loading')
                : searching ? t('studies.searchEmpty', { query: query.trim() }) : filtering ? t('studies.filterEmpty') : t('studies.noTasksYet')}</Text>}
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
        {filterOpen && <TaskFilterPanel filter={filter} buckets={buckets} subjects={subjects} bottom={bottom} onClose={() => onFilterOpen(false)}
          countFor={(draft) => filterTasks(tasks, draft, query, now).length} onApply={(next) => { setFilter(next); onFilterOpen(false); }} />}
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
  section: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.space2, paddingHorizontal: spacing.space1 },
  sectionText: { ...typography.body, fontWeight: '700' },
  empty: { paddingVertical: spacing.space6, gap: spacing.space3, alignItems: 'flex-start' },
  emptyText: { ...typography.body, lineHeight: 22 },
  retry: { minHeight: 44, justifyContent: 'center' }, retryText: { ...typography.body, fontWeight: '600' },
  listWrap: { flex: 1 }, list: { flex: 1 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2 },
  search: { flex: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.space2, borderWidth: 1, borderRadius: radius.radiusFull, paddingHorizontal: spacing.space3 },
  searchInput: { ...typography.body, flex: 1, minWidth: 0, minHeight: 42, paddingVertical: 0 },
  clear: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 8, right: 8, width: 10, height: 10, borderRadius: radius.radiusFull, borderWidth: 2 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.space2 },
  tag: { minHeight: 36, maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: spacing.space1, borderRadius: radius.radiusFull, paddingHorizontal: spacing.space3 },
  tagText: { ...typography.label, fontWeight: '600', flexShrink: 1 },
});
