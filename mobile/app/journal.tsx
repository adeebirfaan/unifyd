import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { buttonColors, buttonStyle } from '@/components/AppButton';
import { Text } from '@/components/AppText';
import { PrimaryButton } from '@/components/auth/PrimaryButton';
import { FilterPanel } from '@/components/FilterPanel';
import { FinanceToast } from '@/components/finance/FinanceToast';
import type { ToastMessage } from '@/components/finance/FinanceToast';
import { CheckInHistory } from '@/components/mind/CheckInHistory';
import { JOURNAL_CATEGORY_COLOUR, JOURNAL_CATEGORY_ICON } from '@/components/mind/journalCategories';
import { JournalSticker } from '@/components/mind/JournalSticker';
import { NotebookPage } from '@/components/mind/NotebookPage';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { useFocusEffect } from '@/hooks/useFocusEffect';
import { bodyPreview, categoryDisplay, JOURNAL_CATEGORIES, layoutFromEntry } from '@/lib/journal';
import type { JournalCategory, JournalEntry } from '@/lib/journal';
import { loadJournalPage } from '@/lib/journalData';
import { groupByLocalDay } from '@/lib/wellbeingOverview';
import type { DayGroup } from '@/lib/wellbeingOverview';
import { useAuth } from '@/providers/AuthProvider';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

type Tab = 'journal' | 'checkins';
type LoadState = 'loading' | 'ready' | 'error';
type Row = JournalEntry & { recorded_at: string };
const PAGE = 30;

/**
 * Journal (2026-12-08, owner decision): the student's private diary, opened from the Wellbeing Journal tile. Two tabs:
 * Journal (entries grouped by day, newest first, with a category filter button) and Check-ins (the former /mood-history page).
 * Entries never go to Poof AI or the weekly summary. The back button stays fixed above the scrolling list.
 */
export default function JournalScreen() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const { tokens } = useAppearance();
  const { language, t } = useI18n();
  const insets = useSafeAreaInsets();
  const locale = language === 'ms' ? 'ms-MY' : 'en-MY';
  const { tab: tabParam, result } = useLocalSearchParams<{ tab?: string; result?: string }>();
  const [tab, setTab] = useState<Tab>(tabParam === 'checkins' ? 'checkins' : 'journal');
  const [category, setCategory] = useState<JournalCategory | null>(null);
  // The choice in the open filter panel; it applies with "Show entries".
  const [filterOpen, setFilterOpen] = useState(false);
  const [draft, setDraft] = useState<JournalCategory | null>(null);
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [limit, setLimit] = useState(PAGE);
  const [hasMore, setHasMore] = useState(false);
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const requestVersion = useRef(0);

  const load = useCallback(async (mode: 'initial' | 'refresh' | 'more', count: number) => {
    const request = ++requestVersion.current;
    if (mode === 'refresh') setRefreshing(true);
    else if (mode === 'more') setLoadingMore(true);
    else setLoadState('loading');
    if (!userId) { setLoadState('error'); setRefreshing(false); setLoadingMore(false); return; }
    try {
      const page = await loadJournalPage(userId, count, category);
      if (request !== requestVersion.current) return;
      setEntries(page.rows); setHasMore(page.hasMore); setLimit(count); setLoadState('ready');
    } catch {
      // A failed Show more keeps the rows already shown.
      if (request === requestVersion.current && mode !== 'more') { setEntries([]); setLoadState('error'); }
    } finally {
      if (request === requestVersion.current) { setRefreshing(false); setLoadingMore(false); }
    }
  }, [userId, category]);

  // The result the writing screen passed back, read once on focus and then cleared.
  const routeResult = useRef(result);
  useEffect(() => { routeResult.current = result; });
  useFocusEffect(useCallback(() => {
    const text = routeResult.current === 'deleted' ? t('journal.deleted') : routeResult.current === 'updated' ? t('journal.updated') : routeResult.current === 'saved' ? t('journal.saved') : null;
    if (text) {
      setToast({ id: Date.now(), text });
      routeResult.current = undefined;
      router.setParams({ result: undefined });
    }
    void load('initial', PAGE);
    return () => { ++requestVersion.current; };
  }, [load, t]));

  const timeOf = (value: string) => new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(new Date(value));
  const dayTitle = (group: DayGroup<Row>) => group.relative === 'today' ? t('wallet.today') : group.relative === 'yesterday' ? t('wallet.yesterday')
    : new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short', ...(group.date.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) }).format(group.date);
  const categoryName = (entry: JournalEntry) => {
    const shown = categoryDisplay(entry);
    return shown.kind === 'preset' ? t(`journal.cat.${shown.category}`) : shown.text || t('journal.cat.other');
  };
  const groups = tab === 'journal' && loadState === 'ready' ? groupByLocalDay(entries.map((entry): Row => ({ ...entry, recorded_at: entry.entry_at }))) : [];
  const stateCard = [styles.stateCard, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }];

  const header = <View>
    <Text accessibilityRole="header" style={[styles.heading, { color: tokens.screenText }]}>{t('journal.title')}</Text>
    <View style={[styles.switcher, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]} accessibilityRole="tablist">
      {(['journal', 'checkins'] as const).map((option) => (
        <Pressable key={option} testID={`journal-tab-${option}`} accessibilityRole="tab" accessibilityState={{ selected: tab === option }} aria-selected={tab === option} onPress={() => setTab(option)}
          style={[styles.switchButton, tab === option && { backgroundColor: tokens.brandBlue }]}>
          <Text style={[styles.switchText, { color: tab === option ? colors.white : tokens.cardMutedText }]}>{t(option === 'journal' ? 'journal.tabJournal' : 'journal.tabCheckins')}</Text>
        </Pressable>
      ))}
    </View>
  </View>;

  return <View style={[styles.root, { backgroundColor: tokens.screenBackground }]}>
    <View style={[styles.topBar, { paddingTop: insets.top + spacing.space2 }]}>
      <Pressable testID="journal-back" onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('common.back')} style={styles.back}>
        <Ionicons name="arrow-back" size={22} color={tokens.screenText} />
      </Pressable>
    </View>
    {tab === 'checkins' ? <CheckInHistory header={header} /> : <FlatList
      testID="journal-list"
      contentContainerStyle={styles.content}
      data={groups}
      keyExtractor={(group) => group.key}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { void load('refresh', limit); }} tintColor={tokens.brandCyan} colors={[tokens.brandBlue]} />}
      ListHeaderComponent={<View>
        {header}
        {/* The one blue card: what this is, and the way to write. */}
        <LinearGradient testID="journal-hero" colors={colors.brandGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
          <View style={styles.heroText}>
            <Text style={styles.heroTitle}>{t('journal.heroTitle')}</Text>
            <Text style={styles.heroBody}>{t('journal.heroBody')}</Text>
            <Pressable testID="journal-new" accessibilityRole="button" onPress={() => router.push('/journal-entry')} style={({ pressed }) => [styles.heroButton, pressed && styles.pressed]}>
              <Ionicons name="create-outline" size={18} color={colors.brandBlue} />
              <Text style={styles.heroButtonText}>{t('journal.new')}</Text>
            </Pressable>
          </View>
          <JournalSticker id="poof-happy" size={88} />
        </LinearGradient>
        {/* The filter button (2026-12-23, as in All expenses): shown once there is something to narrow. */}
        {(category || entries.length > 0) ? <View style={styles.filterRow}>
          <Text accessibilityRole="header" style={[styles.entriesTitle, { color: tokens.screenText }]}>{t('journal.entries')}</Text>
          <Pressable testID="journal-filter" accessibilityRole="button" accessibilityLabel={category ? `${t('journal.filterOpen')}, ${t(`journal.cat.${category}`)}` : t('journal.filterOpen')}
            onPress={() => { setDraft(category); setFilterOpen(true); }}
            style={({ pressed }) => [styles.filterButton, { backgroundColor: tokens.cardBackground, borderColor: category ? tokens.brandCyan : tokens.border }, pressed && styles.pressed]}>
            <Ionicons name="options-outline" size={20} color={category ? tokens.brandCyan : tokens.cardText} />
            {category && <View testID="journal-filter-dot" style={[styles.dot, { backgroundColor: tokens.brandBlue, borderColor: tokens.cardBackground }]} />}
          </Pressable>
        </View> : <View style={styles.filterGap} />}
        {category && <Pressable testID="journal-tag" accessibilityRole="button" accessibilityLabel={t('studies.filterRemove', { name: t(`journal.cat.${category}`) })} hitSlop={4} onPress={() => setCategory(null)}
          style={({ pressed }) => [styles.tag, { backgroundColor: `${tokens.brandBlue}1A` }, pressed && styles.pressed]}>
          <Text numberOfLines={1} style={[styles.tagText, { color: tokens.screenText }]}>{t(`journal.cat.${category}`)}</Text>
          <Ionicons name="close" size={16} color={tokens.screenText} />
        </Pressable>}
      </View>}
      ListEmptyComponent={loadState === 'loading'
        ? <View style={stateCard}><ActivityIndicator size="large" color={tokens.pageAccent} /><Text style={[styles.body, { color: tokens.cardMutedText }]}>{t('journal.loading')}</Text></View>
        : loadState === 'error'
          ? <View style={stateCard}><Text style={[styles.body, { color: tokens.cardText }]}>{t('journal.loadError')}</Text><PrimaryButton onPress={() => { void load('initial', limit); }}>{t('mind.retry')}</PrimaryButton></View>
          : <View testID="journal-empty" style={stateCard}><Ionicons name="book-outline" size={28} color={tokens.pageAccent} /><Text style={[styles.body, { color: tokens.cardMutedText }]}>{t(category ? 'journal.emptyFiltered' : 'journal.empty')}</Text></View>}
      ListFooterComponent={loadState === 'ready' && hasMore
        ? <Pressable testID="journal-more" accessibilityRole="button" accessibilityState={{ busy: loadingMore }} disabled={loadingMore} onPress={() => { void load('more', limit + PAGE); }}
            style={({ pressed }) => [styles.more, buttonStyle('secondary', tokens, true), pressed && styles.pressed]}>
            {loadingMore ? <ActivityIndicator color={buttonColors('secondary', tokens, true).text} /> : <Text style={[styles.moreText, { color: buttonColors('secondary', tokens, true).text }]}>{t('mind.showMore')}</Text>}
          </Pressable>
        : undefined}
      renderItem={({ item: group }) => <View style={styles.group}>
        <Text accessibilityRole="header" style={[styles.dayTitle, { color: tokens.mutedText }]}>{dayTitle(group)}</Text>
        <View style={[styles.list, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
          {group.rows.map((item, index) => {
            const time = timeOf(item.entry_at);
            const name = categoryName(item);
            const title = item.title?.trim() || bodyPreview(item.body, 60);
            const preview = item.title?.trim() ? bodyPreview(item.body, 60) : '';
            const hue = JOURNAL_CATEGORY_COLOUR[item.category] ?? JOURNAL_CATEGORY_COLOUR.other;
            return <Pressable key={item.id} testID={`journal-entry-${item.id}`} accessibilityRole="button" accessibilityLabel={t('journal.entryA11y', { time, category: name, title })}
              onPress={() => router.push({ pathname: '/journal-entry', params: { id: item.id } })}
              style={({ pressed }) => [styles.row, index > 0 && { borderTopWidth: 1, borderTopColor: tokens.border }, pressed && styles.pressed]}>
              <View style={[styles.tile, { backgroundColor: `${hue}1A` }]}><Ionicons name={JOURNAL_CATEGORY_ICON[item.category] ?? JOURNAL_CATEGORY_ICON.other} size={20} color={hue} /></View>
              <View style={styles.rowBody}>
                <Text numberOfLines={1} style={[styles.rowTitle, { color: tokens.cardText }]}>{title}</Text>
                <Text numberOfLines={1} style={[styles.rowMeta, { color: tokens.cardMutedText }]}>{time} · {name}{preview ? ` · ${preview}` : ''}</Text>
              </View>
              {/* A small picture of the page. */}
              <NotebookPage layout={layoutFromEntry(item)} width={44} thumbnail />
            </Pressable>;
          })}
        </View>
      </View>}
    />}
    {/* A Modal here (this is a page, not a sheet), so Android back closes the panel first. Every category is offered:
        older entries load in pages, so the ones in use are not all known, and there is no count for the same reason. */}
    <Modal visible={filterOpen} transparent animationType="fade" onRequestClose={() => setFilterOpen(false)}>
      <FilterPanel idPrefix="journal" bottom={insets.bottom} onClose={() => setFilterOpen(false)} onClear={() => setDraft(null)}
        onApply={() => { setCategory(draft); setFilterOpen(false); }} applyLabel={t('journal.filterShow')}
        groups={[{ label: t('journal.category'), options: [
          { id: 'filter-all', label: t('journal.filterAll'), selected: draft === null, onPress: () => setDraft(null) },
          ...JOURNAL_CATEGORIES.map((id) => ({ id: `filter-${id}`, label: t(`journal.cat.${id}`), selected: draft === id, onPress: () => setDraft(id), icon: { name: JOURNAL_CATEGORY_ICON[id], color: JOURNAL_CATEGORY_COLOUR[id] } })),
        ] }]} />
    </Modal>
    <FinanceToast testID="journal-toast" toast={toast} onDone={() => setToast(null)} />
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: { width: '100%', maxWidth: 568, alignSelf: 'center', paddingHorizontal: spacing.space6 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -spacing.space3 },
  content: { paddingHorizontal: spacing.space6, paddingBottom: 112, width: '100%', maxWidth: 568, alignSelf: 'center' },
  heading: { ...typography.screenTitle },
  switcher: { flexDirection: 'row', borderWidth: 1, borderRadius: radius.radiusFull, padding: spacing.space1, marginTop: spacing.space4, marginBottom: spacing.space4 },
  switchButton: { flex: 1, minHeight: 44, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center' }, switchText: { ...typography.label, fontWeight: '700' },
  hero: { borderRadius: radius.radiusLg, padding: spacing.space5, flexDirection: 'row', alignItems: 'center', gap: spacing.space3, overflow: 'hidden' },
  heroText: { flex: 1, gap: spacing.space1, alignItems: 'flex-start' },
  heroTitle: { ...typography.sectionTitle, color: colors.white }, heroBody: { ...typography.label, color: colors.white, opacity: 0.92 },
  heroButton: { marginTop: spacing.space3, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.space2, paddingHorizontal: spacing.space4, borderRadius: radius.radiusFull, backgroundColor: colors.white },
  heroButtonText: { ...typography.body, fontWeight: '700', color: colors.brandBlue },
  filterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.space5, marginBottom: spacing.space3 },
  filterGap: { height: spacing.space4 },
  entriesTitle: { ...typography.sectionTitle },
  filterButton: { width: 44, height: 44, borderRadius: radius.radiusFull, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 8, right: 8, width: 10, height: 10, borderRadius: radius.radiusFull, borderWidth: 2 },
  tag: { alignSelf: 'flex-start', minHeight: 36, maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: spacing.space1, borderRadius: radius.radiusFull, paddingHorizontal: spacing.space3, marginBottom: spacing.space3 },
  tagText: { ...typography.label, fontWeight: '600', flexShrink: 1 },
  body: { ...typography.body, lineHeight: 23 },
  stateCard: { borderWidth: 1, borderRadius: radius.radiusLg, padding: spacing.space5, gap: spacing.space3, alignItems: 'flex-start' },
  group: { marginBottom: spacing.space4, gap: spacing.space2 },
  dayTitle: { ...typography.label, fontWeight: '600', marginLeft: spacing.space1 },
  list: { borderWidth: 1, borderRadius: radius.radiusLg, overflow: 'hidden' },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: spacing.space3, paddingHorizontal: spacing.space4, paddingVertical: spacing.space3 },
  tile: { width: 40, height: 40, borderRadius: radius.radiusMd, alignItems: 'center', justifyContent: 'center' },
  rowBody: { flex: 1, minWidth: 0, gap: 2 },
  rowTitle: { ...typography.body, fontWeight: '600' }, rowMeta: { ...typography.label },
  more: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: spacing.space1 }, moreText: { ...typography.body, fontWeight: '700' },
  pressed: { opacity: 0.7 },
});
