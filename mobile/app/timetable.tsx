import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/AppText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppButton } from '@/components/AppButton';
import { PrimaryButton } from '@/components/auth/PrimaryButton';
import { ConfirmDialog } from '@/components/finance/ConfirmDialog';
import { FinanceToast } from '@/components/finance/FinanceToast';
import type { ToastMessage } from '@/components/finance/FinanceToast';
import { SelectionField } from '@/components/profile/SelectionField';
import { dayKey } from '@/components/timetable/ClassFields';
import { DayList, listDays } from '@/components/timetable/DayList';
import { WeekGrid } from '@/components/timetable/WeekGrid';
import { ExpenseTextField } from '@/components/wallet/ExpenseTextField';
import { radius, spacing, typography } from '@/constants/theme';
import { useFocusEffect } from '@/hooks/useFocusEffect';
import { isAcademicSession, loadCatalogSessions, readSemesterChoice, writeSemesterChoice } from '@/lib/semesterCourses';
import type { Semester } from '@/lib/semesterCourses';
import { entrySlot, findClashes, isoWeekday } from '@/lib/timetable';
import type { TimetableEntry } from '@/lib/timetable';
import { clearTimetable, loadTimetableEntries } from '@/lib/timetableEntries';
import { hasCourseCatalogue } from '@/constants/universities';
import { useAuth } from '@/providers/AuthProvider';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

type LoadState = 'loading' | 'ready' | 'error';

export default function TimetableScreen() {
  const { session, profile } = useAuth();
  const userId = session?.user.id;
  const catalogue = hasCourseCatalogue(profile?.university, profile?.faculty);
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { saved, updated, deleted, imported } = useLocalSearchParams<{ saved?: string; updated?: string; deleted?: string; imported?: string }>();
  const [sessions, setSessions] = useState<string[]>([]);
  const [initialized, setInitialized] = useState(false);
  const [academicSession, setAcademicSession] = useState('');
  const [semester, setSemester] = useState<Semester>(1);
  const [entries, setEntries] = useState<TimetableEntry[]>([]);
  const [state, setState] = useState<LoadState>('loading');
  const [refreshing, setRefreshing] = useState(false);
  const version = useRef(0);
  // Day view by default (2026-12-06 owner request: the week grid felt cramped); today is chosen first.
  const [view, setView] = useState<'day' | 'week'>('day');
  const [day, setDay] = useState(() => isoWeekday(new Date()));
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [termOpen, setTermOpen] = useState(false);
  const [clearing, setClearing] = useState<'asking' | 'busy' | 'failed' | null>(null);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    // The session list is a convenience; a failure falls back to typing the session.
    // Only UMPSA Faculty of Computing has catalogue sessions; others type the session (2026-12-09).
    void Promise.all([catalogue ? loadCatalogSessions().catch(() => [] as string[]) : Promise.resolve([] as string[]), readSemesterChoice(userId)]).then(([available, choice]) => {
      if (!active) return;
      setSessions(available);
      setAcademicSession(choice?.academicSession ?? (available.length === 1 ? available[0]! : ''));
      setSemester(choice?.semester ?? 1);
      setInitialized(true);
    });
    return () => { active = false; };
  }, [userId, catalogue]);

  const load = useCallback(async (pull = false) => {
    if (!initialized) return;
    const request = ++version.current;
    if (!userId || !isAcademicSession(academicSession)) { setEntries([]); setState('ready'); return; }
    if (pull) setRefreshing(true); else setState('loading');
    try {
      const rows = await loadTimetableEntries(userId, { academicSession: academicSession.trim(), semester });
      if (request !== version.current) return;
      setEntries(rows); setState('ready');
    } catch { if (request === version.current) setState('error'); }
    finally { if (request === version.current) setRefreshing(false); }
  }, [initialized, userId, academicSession, semester]);

  useFocusEffect(useCallback(() => {
    void load();
    const versions = version;
    return () => { ++versions.current; };
  }, [load]));
  // The result a returning screen passed in: the shared pill (leaves by itself), shown once, then the parameter is cleared.
  useFocusEffect(useCallback(() => {
    const text = saved ? t('timetable.saved') : updated ? t('timetable.updated') : deleted ? t('timetable.deleted') : imported ? t('timetable.importSaved', { count: imported }) : null;
    if (!text) return;
    setToast({ id: Date.now(), text });
    router.setParams({ saved: undefined, updated: undefined, deleted: undefined, imported: undefined });
  }, [saved, updated, deleted, imported, t]));
  useEffect(() => {
    if (userId && isAcademicSession(academicSession)) void writeSemesterChoice(userId, { academicSession: academicSession.trim(), semester }).catch(() => undefined);
  }, [userId, academicSession, semester]);

  const validSession = isAcademicSession(academicSession);
  const params = { session: academicSession.trim(), semester: String(semester) };
  const sessionOptions = [...new Set([...sessions, ...(academicSession ? [academicSession] : [])])].map((id) => ({ id, label: id }));
  const clashes = findClashes(entries.map(entrySlot));
  const clashing = new Set(clashes.flatMap(([a, b]) => [a.key, b.key]));
  const pad = (value: number) => String(value).padStart(2, '0');
  const card = [styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }];

  // A weekend day with no classes is not offered, so fall back to Monday.
  const shownDay = listDays(entries).includes(day) ? day : 1;
  const openEntry = (entry: TimetableEntry) => router.push({ pathname: '/timetable-entry', params: { ...params, id: entry.id } });
  const addClass = () => router.push({ pathname: '/timetable-entry', params: view === 'day' ? { ...params, day: String(shownDay) } : params });
  async function clearAll() {
    if (!userId || clearing === 'busy') return;
    setClearing('busy');
    try {
      await clearTimetable(userId, { academicSession: academicSession.trim(), semester });
      setClearing(null);
      setToast({ id: Date.now(), text: t('timetable.cleared') });
      void load();
    } catch { setClearing('failed'); }
  }
  const termLine = validSession ? t('studies.semesterLabel', { session: academicSession.trim(), semester }) : t('timetable.chooseTerm');

  return <><ScrollView style={{ backgroundColor: tokens.screenBackground }} contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.space4, paddingBottom: insets.bottom + spacing.space8 }]}
    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { void load(true); }} tintColor={tokens.brandCyan} colors={[tokens.brandBlue]} />} keyboardShouldPersistTaps="handled">
    <View style={styles.topRow}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={() => router.back()} style={styles.back}><Ionicons name="arrow-back" size={22} color={tokens.screenText} /></Pressable>
      {/* Import is a quiet text action; Add class is the one main button (2026-12-06). */}
      <Pressable testID="timetable-import" accessibilityRole="button" accessibilityState={{ disabled: !validSession }} disabled={!validSession} onPress={() => router.push({ pathname: '/timetable-import', params })}
        style={({ pressed }) => [styles.importLink, (pressed || !validSession) && styles.dimmed]}>
        <Ionicons name="cloud-upload-outline" size={18} color={tokens.pageAccent} /><Text style={[styles.importText, { color: tokens.pageAccent }]}>{t('timetable.importShort')}</Text>
      </Pressable>
    </View>
    <View style={styles.titleBlock}>
      <Text style={[styles.title, { color: tokens.screenText }]} accessibilityRole="header">{t('timetable.title')}</Text>
      <Pressable testID="timetable-term" accessibilityRole="button" accessibilityLabel={`${t('timetable.termTitle')}: ${termLine}`} onPress={() => setTermOpen(true)} hitSlop={6}
        style={({ pressed }) => [styles.termRow, pressed && styles.dimmed]}>
        <Text style={[styles.termText, { color: validSession ? tokens.mutedText : tokens.pageAccent }]}>{termLine}</Text>
        <Ionicons name="chevron-down" size={16} color={validSession ? tokens.mutedText : tokens.pageAccent} />
      </Pressable>
    </View>
    {!validSession ? <Pressable onPress={() => setTermOpen(true)} style={card}><Ionicons name="calendar-outline" size={28} color={tokens.brandCyan} /><Text style={[styles.muted, { color: tokens.cardMutedText }]}>{t('timetable.chooseSession')}</Text></Pressable>
      : state === 'loading' ? <View style={card}><ActivityIndicator color={tokens.brandCyan} /><Text style={[styles.muted, { color: tokens.cardMutedText }]}>{t('timetable.loading')}</Text></View>
        : state === 'error' ? <View style={card}><Text style={[styles.muted, { color: tokens.cardText }]}>{t('timetable.loadError')}</Text><PrimaryButton onPress={() => { void load(); }}>{t('timetable.retry')}</PrimaryButton></View>
          : <>
            <View accessibilityRole="tablist" style={[styles.switch, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
              {(['day', 'week'] as const).map((choice) => {
                const selected = view === choice;
                return <Pressable key={choice} testID={`timetable-view-${choice}`} accessibilityRole="tab" accessibilityState={{ selected }} aria-selected={selected} onPress={() => setView(choice)}
                  style={({ pressed }) => [styles.switchOption, selected && { backgroundColor: tokens.cardElevated }, pressed && styles.dimmed]}>
                  <Text style={[styles.switchText, { color: selected ? tokens.cardText : tokens.cardMutedText }]}>{t(choice === 'day' ? 'timetable.viewDay' : 'timetable.viewWeek')}</Text>
                </Pressable>;
              })}
            </View>
            {!entries.length && <View style={card} testID="timetable-empty"><Ionicons name="calendar-outline" size={28} color={tokens.brandCyan} /><Text style={[styles.muted, { color: tokens.cardMutedText }]}>{t('timetable.empty')}</Text></View>}
            {view === 'day'
              ? <DayList entries={entries} clashing={clashing} day={shownDay} onDay={setDay} onOpen={openEntry} />
              : <View style={styles.gridWrap}>
                <WeekGrid entries={entries} clashing={clashing} onOpen={openEntry}
                  onAdd={(weekday, hour) => router.push({ pathname: '/timetable-entry', params: { ...params, day: String(weekday), start: `${pad(hour)}:00`, end: `${pad(hour)}:50` } })} />
              </View>}
            {clashes.length > 0 && <View style={card} testID="timetable-clashes">
              <View style={styles.row}><Ionicons name="alert-circle-outline" size={20} color={tokens.cardErrorText} /><Text style={[styles.cardTitle, { color: tokens.cardText }]}>{t('timetable.clashTitle')}</Text></View>
              <Text style={[styles.muted, { color: tokens.cardMutedText }]}>{t('timetable.clashHelper')}</Text>
              {clashes.map(([a, b]) => <Text key={`${a.key}-${b.key}`} style={[styles.muted, { color: tokens.cardErrorText }]}>{t('timetable.clashPair', { a: a.label, b: b.label, day: t(dayKey(a.day!)) })}</Text>)}
            </View>}
            <AppButton testID="timetable-add" label={t('timetable.add')} onPress={addClass} />
            {entries.length > 0 && <AppButton testID="timetable-clear" variant="danger" onPage icon="trash-outline" label={t('timetable.clear')} onPress={() => setClearing('asking')} />}
          </>}
    <View style={styles.notice}><Ionicons name="information-circle-outline" size={19} color={tokens.mutedText} /><Text style={[styles.noticeText, { color: tokens.mutedText }]}>{t('timetable.notOfficial')}</Text></View>
  </ScrollView>

  <ConfirmDialog testID="timetable-clear-dialog" visible={clearing !== null} destructive busy={clearing === 'busy'} title={t('timetable.clearConfirm')}
    body={t(entries.length === 1 ? 'timetable.clearBodyOne' : 'timetable.clearBodyMany', { count: entries.length, session: academicSession.trim(), semester })}
    error={clearing === 'failed' ? t('timetable.clearError') : null} confirmLabel={t('timetable.clearAction')} cancelLabel={t('timetable.cancel')}
    onConfirm={() => { void clearAll(); }} onCancel={() => setClearing(null)} />

  {/* Session and semester live in a sheet behind the one-line summary under the title. */}
  <Modal visible={termOpen} transparent animationType="slide" onRequestClose={() => setTermOpen(false)}>
    <View style={styles.sheetRoot}>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: tokens.modalScrim }]} accessibilityLabel={t('timetable.termDone')} onPress={() => setTermOpen(false)} />
      <View testID="timetable-term-sheet" accessibilityViewIsModal aria-modal style={[styles.sheet, { backgroundColor: tokens.cardBackground, borderColor: tokens.border, paddingBottom: insets.bottom + spacing.space5 }]}>
        <View style={[styles.handle, { backgroundColor: tokens.border }]} />
        <Text accessibilityRole="header" style={[styles.cardTitle, { color: tokens.cardText }]}>{t('timetable.termTitle')}</Text>
        {sessionOptions.length ? <SelectionField label={t('semester.session')} value={academicSession || null} placeholder={t('semester.sessionPlaceholder')} options={sessionOptions} onSelect={setAcademicSession} labelOnCard />
          : <><ExpenseTextField label={t('semester.sessionManual')} value={academicSession} onChangeText={setAcademicSession} placeholder="2026/2027" maxLength={9} /><Text style={[styles.muted, { color: tokens.cardMutedText }]}>{t('semester.sessionManualHint')}</Text></>}
        <SelectionField label={t('semester.semester')} value={String(semester)} placeholder={t('semester.semester1')} options={[{ id: '1', label: t('semester.semester1') }, { id: '2', label: t('semester.semester2') }]} onSelect={(id) => setSemester(Number(id) as Semester)} labelOnCard />
        <AppButton label={t('timetable.termDone')} onPress={() => setTermOpen(false)} />
      </View>
    </View>
  </Modal>
  <FinanceToast testID="timetable-toast" toast={toast} onDone={() => setToast(null)} /></>;
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 568, alignSelf: 'center', paddingHorizontal: spacing.space6, gap: spacing.space4 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { width: 44, height: 44, justifyContent: 'center' },
  importLink: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.space1, paddingHorizontal: spacing.space2 },
  importText: { ...typography.body, fontWeight: '600' },
  titleBlock: { gap: spacing.space1 },
  termRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space1, alignSelf: 'flex-start', minHeight: 32 },
  termText: { ...typography.body, fontWeight: '500' },
  switch: { flexDirection: 'row', borderWidth: 1, borderRadius: radius.radiusFull, padding: 4, alignSelf: 'flex-start' },
  switchOption: { minHeight: 40, minWidth: 96, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.space4 },
  switchText: { ...typography.body, fontSize: 15, fontWeight: '600' },
  sheetRoot: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: radius.radiusLg, borderTopRightRadius: radius.radiusLg, borderWidth: 1, padding: spacing.space5, gap: spacing.space4 },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2 },
  title: { ...typography.screenTitle }, helper: { ...typography.body, lineHeight: 23 },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.space2 }, noticeText: { ...typography.label, flex: 1, lineHeight: 20 },
  card: { borderRadius: radius.radiusLg, borderWidth: 1, padding: spacing.space5, gap: spacing.space3 }, cardTitle: { ...typography.sectionTitle, flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2 }, muted: { ...typography.body, lineHeight: 22 },
  gridWrap: { marginHorizontal: -spacing.space4 }, dimmed: { opacity: 0.5 },
});
