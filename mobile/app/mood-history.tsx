import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { buttonColors, buttonStyle } from '@/components/AppButton';
import { Text, TextInput } from '@/components/AppText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/auth/PrimaryButton';
import { FinanceToast } from '@/components/finance/FinanceToast';
import type { ToastMessage } from '@/components/finance/FinanceToast';
import { LevelChoices } from '@/components/mind/LevelChoices';
import { MOOD_ICONS, STRESS_ICONS } from '@/components/mind/levelIcons';
import { MoodTrendCard } from '@/components/mind/MoodTrendCard';
import { radius, spacing, typography } from '@/constants/theme';
import { CHECK_IN_LEVELS, formatCheckInDate, moodLabelKey, stressLabelKey } from '@/lib/moodEntries';
import type { CheckInLevel, MoodEntry } from '@/lib/moodEntries';
import { moodPeriodBounds, summarizeMoodTrend } from '@/lib/moodTrends';
import type { MoodTrend, TrendEntry, TrendPeriod } from '@/lib/moodTrends';
import { supabase } from '@/lib/supabase';
import { groupByLocalDay, notePreview } from '@/lib/wellbeingOverview';
import type { DayGroup } from '@/lib/wellbeingOverview';
import { useAuth } from '@/providers/AuthProvider';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

type LoadState = 'loading' | 'ready' | 'error';
const TREND_PAGE_SIZE = 500;
const HISTORY_PAGE = 20;

/**
 * Mind History (2026-11-15; polished 2026-12-07): check-ins grouped by day as short rows, newest first, 20 at a time with
 * Show more. Tapping a row opens the edit sheet, where Delete is confirmed in place (SRS-FR-605 to 607; behaviour
 * unchanged). Trends shows the 7- or 30-day view.
 */
export default function MoodHistoryScreen() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const { tokens } = useAppearance();
  const { language, t } = useI18n();
  const insets = useSafeAreaInsets();
  const locale = language === 'ms' ? 'ms-MY' : 'en-MY';
  const [view, setView] = useState<'entries' | 'trends'>('entries');
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [entries, setEntries] = useState<MoodEntry[]>([]);
  const [limit, setLimit] = useState(HISTORY_PAGE);
  const [hasMore, setHasMore] = useState(false);
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [trendPeriod, setTrendPeriod] = useState<TrendPeriod>(7);
  const [trend, setTrend] = useState<MoodTrend | null>(null);
  const [trendState, setTrendState] = useState<LoadState>('loading');
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  const [editTarget, setEditTarget] = useState<MoodEntry | null>(null);
  const [editMood, setEditMood] = useState<CheckInLevel>(3);
  const [editStress, setEditStress] = useState<CheckInLevel>(3);
  const [editNote, setEditNote] = useState('');
  const [updating, setUpdating] = useState(false);
  const [updateError, setUpdateError] = useState(false);
  const requestVersion = useRef(0);
  const trendRequestVersion = useRef(0);

  // One more row than shown tells whether Show more is needed.
  const loadHistory = useCallback(async (mode: 'initial' | 'refresh' | 'more', count: number) => {
    const request = ++requestVersion.current;
    if (mode === 'refresh') setRefreshing(true);
    else if (mode === 'more') setLoadingMore(true);
    else setLoadState('loading');
    if (!userId) { setLoadState('error'); setRefreshing(false); setLoadingMore(false); return; }
    try {
      const { data, error } = await supabase.from('mood_entries')
        .select('id,mood_level,stress_level,note,recorded_at')
        .eq('user_id', userId)
        .order('recorded_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(count + 1);
      if (request !== requestVersion.current) return;
      if (error) throw error;
      const rows = (data ?? []) as MoodEntry[];
      setEntries(rows.slice(0, count));
      setHasMore(rows.length > count);
      setLimit(count);
      setLoadState('ready');
    } catch {
      // A failed Show more keeps the rows already shown.
      if (request === requestVersion.current && mode !== 'more') { setEntries([]); setLoadState('error'); }
    } finally {
      if (request === requestVersion.current) { setRefreshing(false); setLoadingMore(false); }
    }
  }, [userId]);

  const loadTrends = useCallback(async () => {
    const request = ++trendRequestVersion.current;
    setTrendState('loading');
    if (!userId) { setTrendState('error'); return; }
    const now = new Date();
    const bounds = moodPeriodBounds(trendPeriod, now);
    try {
      const rows: TrendEntry[] = [];
      for (let offset = 0; ; offset += TREND_PAGE_SIZE) {
        const { data, error } = await supabase.from('mood_entries')
          .select('mood_level,stress_level,recorded_at')
          .eq('user_id', userId)
          .gte('recorded_at', bounds.previousStart.toISOString())
          .lt('recorded_at', bounds.endExclusive.toISOString())
          .order('recorded_at', { ascending: false })
          .order('id', { ascending: false })
          .range(offset, offset + TREND_PAGE_SIZE - 1);
        if (request !== trendRequestVersion.current) return;
        if (error) throw error;
        const page = (data ?? []) as TrendEntry[];
        rows.push(...page);
        if (page.length < TREND_PAGE_SIZE) break;
      }
      setTrend(summarizeMoodTrend(rows, trendPeriod, now));
      setTrendState('ready');
    } catch {
      if (request === trendRequestVersion.current) { setTrend(null); setTrendState('error'); }
    }
  }, [userId, trendPeriod]);

  // Opening the page starts from the newest page again.
  useFocusEffect(useCallback(() => {
    void loadHistory('initial', HISTORY_PAGE);
    return () => { ++requestVersion.current; };
  }, [loadHistory]));

  useFocusEffect(useCallback(() => {
    void loadTrends();
    return () => { ++trendRequestVersion.current; };
  }, [loadTrends]));

  function closeEdit() {
    if (updating || deleting) return;
    setEditTarget(null); setConfirmDelete(false);
  }

  async function deleteEntry() {
    if (!editTarget || !userId || deleting) return;
    setDeleting(true); setDeleteError(false);
    try {
      const { data, error } = await supabase.from('mood_entries').delete()
        .eq('id', editTarget.id).eq('user_id', userId).select('id').maybeSingle();
      if (error || !data) throw error ?? new Error('No check-in deleted');
      setEditTarget(null); setConfirmDelete(false);
      setToast({ id: Date.now(), text: t('mind.deleted') });
      await Promise.all([loadHistory('refresh', limit), loadTrends()]);
    } catch { setDeleteError(true); }
    finally { setDeleting(false); }
  }

  function openEdit(entry: MoodEntry) {
    setEditTarget(entry);
    setEditMood(entry.mood_level);
    setEditStress(entry.stress_level);
    setEditNote(entry.note ?? '');
    setUpdateError(false); setDeleteError(false); setConfirmDelete(false);
  }

  async function updateEntry() {
    if (!editTarget || !userId || updating) return;
    setUpdating(true); setUpdateError(false);
    try {
      // Only the self-reported levels and note change; the recorded time and ownership stay as saved.
      const { data, error } = await supabase.from('mood_entries')
        .update({ mood_level: editMood, stress_level: editStress, note: editNote.trim() || null })
        .eq('id', editTarget.id).eq('user_id', userId).select('id').maybeSingle();
      if (error || !data) throw error ?? new Error('No check-in updated');
      setEditTarget(null);
      setToast({ id: Date.now(), text: t('mind.updated') });
      await Promise.all([loadHistory('refresh', limit), loadTrends()]);
    } catch { setUpdateError(true); }
    finally { setUpdating(false); }
  }

  const moodChoices = CHECK_IN_LEVELS.map((value, index) => ({ value, label: t(moodLabelKey(value)), icon: MOOD_ICONS[index] }));
  const stressChoices = CHECK_IN_LEVELS.map((value, index) => ({ value, label: t(stressLabelKey(value)), icon: STRESS_ICONS[index] }));
  const stateCard = [styles.stateCard, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }];
  const groups = view === 'entries' && loadState === 'ready' ? groupByLocalDay(entries) : [];
  const timeOf = (value: string) => new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(new Date(value));
  const dayTitle = (group: DayGroup<MoodEntry>) => group.relative === 'today' ? t('wallet.today') : group.relative === 'yesterday' ? t('wallet.yesterday')
    : new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short', ...(group.date.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) }).format(group.date);

  return <View style={styles.root}>
    <FlatList
      style={{ backgroundColor: tokens.screenBackground }}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.space4 }]}
      data={groups}
      keyExtractor={(group) => group.key}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { void Promise.all([loadHistory('refresh', limit), loadTrends()]); }} tintColor={tokens.brandCyan} colors={[tokens.brandBlue]} />}
      ListHeaderComponent={<View>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('common.back')} style={styles.back}>
          <Ionicons name="arrow-back" size={22} color={tokens.screenText} />
        </Pressable>
        <Text accessibilityRole="header" style={[styles.heading, { color: tokens.screenText }]}>{t('mind.viewHistory')}</Text>
        <View style={[styles.switcher, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]} accessibilityRole="tablist">
          {(['entries', 'trends'] as const).map((option) => (
            <Pressable key={option} testID={`mind-view-${option}`} accessibilityRole="tab" accessibilityState={{ selected: view === option }} aria-selected={view === option} onPress={() => setView(option)}
              style={[styles.switchButton, view === option && { backgroundColor: tokens.cardElevated }]}>
              <Text style={[styles.switchText, { color: view === option ? tokens.pageAccent : tokens.cardMutedText }]}>{t(option === 'entries' ? 'mind.viewEntries' : 'mind.viewTrends')}</Text>
            </Pressable>
          ))}
        </View>
        {view === 'trends' && <MoodTrendCard period={trendPeriod} onPeriodChange={setTrendPeriod} state={trendState} trend={trend} onRetry={() => { void loadTrends(); }} />}
      </View>}
      ListEmptyComponent={view !== 'entries' ? undefined : loadState === 'loading'
        ? <View style={stateCard}><ActivityIndicator size="large" color={tokens.pageAccent} /><Text style={[styles.body, { color: tokens.cardMutedText }]}>{t('mind.loading')}</Text></View>
        : loadState === 'error'
          ? <View style={stateCard}><Text style={[styles.body, { color: tokens.cardText }]}>{t('mind.loadError')}</Text><PrimaryButton onPress={() => { void loadHistory('initial', limit); }}>{t('mind.retry')}</PrimaryButton></View>
          : <View style={stateCard}><Ionicons name="heart-outline" size={28} color={tokens.pageAccent} /><Text style={[styles.body, { color: tokens.cardMutedText }]}>{t('mind.emptyTitle')}</Text></View>}
      ListFooterComponent={view === 'entries' && loadState === 'ready' && hasMore
        ? <Pressable testID="mind-history-more" accessibilityRole="button" accessibilityState={{ busy: loadingMore }} disabled={loadingMore} onPress={() => { void loadHistory('more', limit + HISTORY_PAGE); }}
            style={({ pressed }) => [styles.more, buttonStyle('secondary', tokens, true), pressed && styles.pressed]}>
            {loadingMore ? <ActivityIndicator color={buttonColors('secondary', tokens, true).text} /> : <Text style={[styles.moreText, { color: buttonColors('secondary', tokens, true).text }]}>{t('mind.showMore')}</Text>}
          </Pressable>
        : undefined}
      renderItem={({ item: group }) => <View style={styles.group}>
        <Text accessibilityRole="header" style={[styles.dayTitle, { color: tokens.mutedText }]}>{dayTitle(group)}</Text>
        <View style={[styles.list, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
          {group.rows.map((item, index) => {
            const mood = t(moodLabelKey(item.mood_level));
            const stress = t(stressLabelKey(item.stress_level));
            const time = timeOf(item.recorded_at);
            const note = notePreview(item.note);
            return <Pressable key={item.id} testID={`mind-entry-${item.id}`} accessibilityRole="button" accessibilityLabel={t('mind.entryA11y', { time, mood, stress })}
              disabled={deleting || updating} onPress={() => openEdit(item)}
              style={({ pressed }) => [styles.row, index > 0 && { borderTopWidth: 1, borderTopColor: tokens.border }, pressed && styles.pressed]}>
              <View style={[styles.face, { backgroundColor: tokens.cardElevated }]}><Ionicons name={MOOD_ICONS[item.mood_level - 1]} size={22} color={tokens.pageAccent} /></View>
              <View style={styles.rowBody}>
                <Text numberOfLines={1} style={[styles.rowTitle, { color: tokens.cardText }]}>{mood}</Text>
                <Text numberOfLines={1} style={[styles.rowMeta, { color: tokens.cardMutedText }]}>{time} · {t('mind.stressIs', { level: stress })}{note ? ` · ${note}` : ''}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={tokens.cardMutedText} />
            </Pressable>;
          })}
        </View>
      </View>}
    />
    <Modal visible={!!editTarget} transparent animationType="slide" onRequestClose={closeEdit}>
      <View style={styles.sheetRoot}>
        <Pressable style={[styles.scrim, { backgroundColor: tokens.modalScrim }]} disabled={updating || deleting} onPress={closeEdit} accessibilityLabel={t('mind.cancel')} />
        <View testID="mind-edit-sheet" style={[styles.sheet, { backgroundColor: tokens.cardBackground, borderColor: tokens.border, paddingBottom: Math.max(insets.bottom, spacing.space4) }]} accessibilityViewIsModal>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.sheetContent}>
            <View style={[styles.handle, { backgroundColor: tokens.sheetHandle }]} />
            <Text style={[styles.cardTitle, { color: tokens.cardText }]}>{t('mind.editTitle')}</Text>
            {editTarget && <Text style={[styles.date, { color: tokens.cardMutedText }]}>{t('mind.editTime', { date: formatCheckInDate(editTarget.recorded_at, language) })}</Text>}
            {confirmDelete ? <View testID="mind-delete-confirm" style={styles.confirm}>
              <Text style={[styles.cardTitle, { color: tokens.cardText }]}>{t('mind.deleteConfirm')}</Text>
              <Text style={[styles.body, { color: tokens.cardMutedText }]}>{t('mind.deleteBody')}</Text>
              {deleteError && <Text style={[styles.error, { color: tokens.cardErrorText }]} accessibilityRole="alert">{t('mind.deleteError')}</Text>}
              <View style={styles.dialogActions}>
                <Pressable accessibilityRole="button" disabled={deleting} onPress={() => { setConfirmDelete(false); setDeleteError(false); }} style={[styles.dialogButton, buttonStyle('secondary', tokens)]}><Text style={[styles.dialogLabel, { color: buttonColors('secondary', tokens).text }]}>{t('mind.cancel')}</Text></Pressable>
                <Pressable testID="mind-delete-yes" accessibilityRole="button" accessibilityState={{ disabled: deleting, busy: deleting }} disabled={deleting} onPress={() => { void deleteEntry(); }} style={[styles.dialogButton, buttonStyle('dangerFilled', tokens)]}>
                  {deleting ? <ActivityIndicator color={buttonColors('dangerFilled', tokens).text} /> : <Text style={[styles.dialogLabel, { color: buttonColors('dangerFilled', tokens).text }]}>{t('mind.delete')}</Text>}
                </Pressable>
              </View>
            </View> : <>
              <LevelChoices label={t('mind.mood')} choices={moodChoices} selected={editMood} onSelect={setEditMood} disabled={updating} />
              <LevelChoices label={t('mind.stress')} choices={stressChoices} selected={editStress} onSelect={setEditStress} disabled={updating} />
              <TextInput accessibilityLabel={t('mind.note')} value={editNote} onChangeText={setEditNote} placeholder={t('mind.notePlaceholder')} placeholderTextColor={tokens.cardMutedText} selectionColor={tokens.brandCyan} multiline textAlignVertical="top" editable={!updating} style={[styles.noteInput, { backgroundColor: tokens.cardElevated, borderColor: tokens.border, color: tokens.cardText }]} />
              {updateError && <Text style={[styles.error, { color: tokens.cardErrorText }]} accessibilityRole="alert">{t('mind.updateError')}</Text>}
              <View style={styles.dialogActions}>
                <Pressable accessibilityRole="button" disabled={updating} onPress={closeEdit} style={[styles.dialogButton, buttonStyle('secondary', tokens)]}><Text style={[styles.dialogLabel, { color: buttonColors('secondary', tokens).text }]}>{t('mind.cancel')}</Text></Pressable>
                <View style={styles.saveAction}><PrimaryButton onPress={() => { void updateEntry(); }} loading={updating}>{t(updating ? 'mind.saving' : 'mind.saveChanges')}</PrimaryButton></View>
              </View>
              <Pressable testID="mind-edit-delete" accessibilityRole="button" accessibilityLabel={t('mind.deleteEntry')} disabled={updating} onPress={() => { setDeleteError(false); setConfirmDelete(true); }}
                style={({ pressed }) => [styles.quietDelete, pressed && styles.pressed]}>
                <Ionicons name="trash-outline" size={16} color={tokens.cardErrorText} />
                <Text style={[styles.quietDeleteText, { color: tokens.cardErrorText }]}>{t('mind.deleteEntry')}</Text>
              </Pressable>
            </>}
          </ScrollView>
        </View>
      </View>
    </Modal>
    <FinanceToast testID="mind-history-toast" toast={toast} onDone={() => setToast(null)} />
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingHorizontal: spacing.space6, paddingBottom: 112, width: '100%', maxWidth: 568, alignSelf: 'center' },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -spacing.space3, marginBottom: spacing.space3 },
  heading: { ...typography.screenTitle },
  switcher: { flexDirection: 'row', borderWidth: 1, borderRadius: radius.radiusFull, padding: spacing.space1, marginTop: spacing.space5, marginBottom: spacing.space4 },
  switchButton: { flex: 1, minHeight: 44, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center' }, switchText: { ...typography.label, fontWeight: '700' },
  cardTitle: { ...typography.sectionTitle }, body: { ...typography.body, lineHeight: 23 }, error: { ...typography.label },
  stateCard: { borderWidth: 1, borderRadius: radius.radiusLg, padding: spacing.space5, gap: spacing.space3, alignItems: 'flex-start' },
  group: { marginBottom: spacing.space4, gap: spacing.space2 },
  dayTitle: { ...typography.label, fontWeight: '600', marginLeft: spacing.space1 },
  list: { borderWidth: 1, borderRadius: radius.radiusLg, overflow: 'hidden' },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: spacing.space3, paddingHorizontal: spacing.space4, paddingVertical: spacing.space3 },
  face: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  rowBody: { flex: 1, minWidth: 0, gap: 2 },
  rowTitle: { ...typography.body, fontWeight: '600' }, rowMeta: { ...typography.label },
  more: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: spacing.space1 }, moreText: { ...typography.body, fontWeight: '700' },
  date: { ...typography.label },
  noteInput: { ...typography.body, minHeight: 88, borderWidth: 1, borderRadius: radius.radiusMd, paddingHorizontal: spacing.space4, paddingVertical: spacing.space3 },
  sheetRoot: { flex: 1, justifyContent: 'flex-end' }, sheet: { maxHeight: '88%', width: '100%', maxWidth: 568, alignSelf: 'center', borderWidth: 1, borderTopLeftRadius: radius.radiusLg, borderTopRightRadius: radius.radiusLg, paddingHorizontal: spacing.space5, paddingTop: spacing.space3 },
  handle: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: spacing.space2 },
  sheetContent: { gap: spacing.space4, paddingBottom: spacing.space2 }, saveAction: { flex: 1 }, scrim: { ...StyleSheet.absoluteFill },
  confirm: { gap: spacing.space3 },
  dialogActions: { flexDirection: 'row', gap: spacing.space3 }, dialogButton: { flex: 1, minHeight: 50, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.space2 }, dialogLabel: { ...typography.body, fontWeight: '700' },
  quietDelete: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.space2 }, quietDeleteText: { ...typography.body, fontWeight: '600' },
  pressed: { opacity: 0.7 },
});
