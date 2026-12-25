import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/AppButton';
import { Text } from '@/components/AppText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/auth/PrimaryButton';
import { FinanceToast } from '@/components/finance/FinanceToast';
import type { ToastMessage } from '@/components/finance/FinanceToast';
import { SelectionField } from '@/components/profile/SelectionField';
import { courseColour } from '@/components/timetable/WeekGrid';
import { ExpenseTextField } from '@/components/wallet/ExpenseTextField';
import { radius, spacing, typography } from '@/constants/theme';
import { hasCourseCatalogue } from '@/constants/universities';
import { creditSummary, isAcademicSession, loadCatalogCourses, loadCatalogSessions, loadStudentCourses, parseCreditHours, readSemesterChoice, writeSemesterChoice } from '@/lib/semesterCourses';
import type { CatalogCourse, Semester, StudentSemesterCourse } from '@/lib/semesterCourses';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

type LoadState = 'loading' | 'ready' | 'error';
type FormState = 'new' | StudentSemesterCourse | null;

export default function MySemesterScreen() {
  const { session, profile } = useAuth();
  const userId = session?.user.id;
  // The subject catalogue is UMPSA Faculty of Computing only; others add their own subjects (2026-12-09).
  const catalogue = hasCourseCatalogue(profile?.university, profile?.faculty);
  const { mode, tokens } = useAppearance();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const [sessions, setSessions] = useState<string[]>([]);
  const [initialized, setInitialized] = useState(false);
  const [initializationError, setInitializationError] = useState(false);
  const [initializationAttempt, setInitializationAttempt] = useState(0);
  const requestVersion = useRef(0);
  const [academicSession, setAcademicSession] = useState('');
  const [semester, setSemester] = useState<Semester>(1);
  const [selected, setSelected] = useState<StudentSemesterCourse[]>([]);
  const [state, setState] = useState<LoadState>('loading');
  const [refreshing, setRefreshing] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [catalogState, setCatalogState] = useState<LoadState>('loading');
  const [catalog, setCatalog] = useState<CatalogCourse[]>([]);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState<FormState>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [credits, setCredits] = useState('');
  const [fieldError, setFieldError] = useState<'name' | 'credits' | null>(null);
  const [confirm, setConfirm] = useState<StudentSemesterCourse | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const showToast = (text: string) => setToast({ id: Date.now(), text });
  const [termOpen, setTermOpen] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [addedCount, setAddedCount] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void Promise.all([catalogue ? loadCatalogSessions() : Promise.resolve([] as string[]), readSemesterChoice(userId)]).then(([available, saved]) => {
      if (!active) return;
      setSessions(available);
      setAcademicSession(saved?.academicSession ?? (available.length === 1 ? available[0] : ''));
      setSemester(saved?.semester ?? 1);
      setInitialized(true);
    }).catch(() => { if (active) { setInitializationError(true); setState('error'); } });
    return () => { active = false; };
  }, [userId, initializationAttempt, catalogue]);

  const loadSelected = useCallback(async (pull = false) => {
    if (!initialized) return;
    const request = ++requestVersion.current;
    if (!userId || !isAcademicSession(academicSession)) { setSelected([]); setState('ready'); return; }
    if (pull) setRefreshing(true); else setState('loading');
    try {
      const rows = await loadStudentCourses(userId, { academicSession: academicSession.trim(), semester });
      if (request !== requestVersion.current) return;
      setSelected(rows);
      setState('ready');
    } catch { if (request === requestVersion.current) setState('error'); }
    finally { if (request === requestVersion.current) setRefreshing(false); }
  }, [initialized, userId, academicSession, semester]);

  useEffect(() => {
    let active = true;
    const versions = requestVersion;
    void Promise.resolve().then(() => { if (active) return loadSelected(); });
    return () => { active = false; ++versions.current; };
  }, [loadSelected]);
  useEffect(() => {
    if (userId && isAcademicSession(academicSession)) void writeSemesterChoice(userId, { academicSession: academicSession.trim(), semester }).catch(() => undefined);
  }, [userId, academicSession, semester]);

  const summary = creditSummary(selected);
  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return term ? catalog.filter((course) => `${course.course_code} ${course.course_name}`.toLocaleLowerCase().includes(term)) : catalog;
  }, [catalog, search]);
  const sessionOptions = [...new Set([...sessions, ...(academicSession ? [academicSession] : [])])].map((id) => ({ id, label: id }));

  async function openCatalog() {
    if (!isAcademicSession(academicSession)) { setActionError(t('semester.sessionFormat')); return; }
    setActionError(null); setSearch(''); setAddedCount(0); setPickerOpen(true); setCatalogState('loading');
    try { setCatalog(await loadCatalogCourses({ academicSession: academicSession.trim(), semester })); setCatalogState('ready'); }
    catch { setCatalogState('error'); }
  }

  // The picker stays open so several subjects can be added in one go; each row shows its own progress.
  async function selectCatalog(course: CatalogCourse) {
    if (!userId || addingId) return;
    setActionError(null);
    if (selected.some((row) => row.catalog_course_id === course.id)) { setActionError(t('semester.alreadySelected')); return; }
    setAddingId(course.id);
    try {
      const existing = await supabase.from('student_semester_courses').select('id').eq('user_id', userId)
        .eq('academic_session', academicSession.trim()).eq('semester', semester).eq('catalog_course_id', course.id).limit(1);
      if (existing.error) throw existing.error;
      if (existing.data?.length) { setActionError(t('semester.alreadySelected')); return; }
      const { error } = await supabase.from('student_semester_courses').insert({
        user_id: userId, academic_session: academicSession.trim(), semester,
        catalog_course_id: course.id, course_code: course.course_code, course_name: course.course_name,
        credit_hours: course.credit_hours, is_custom: false,
      });
      if (error) throw error;
      setAddedCount((count) => count + 1);
      await loadSelected(true);
    } catch { setActionError(t('semester.saveError')); }
    finally { setAddingId(null); }
  }

  function closePicker() {
    if (addingId) return;
    setPickerOpen(false);
    if (addedCount) showToast(addedCount === 1 ? t('semester.subjectSaved') : t('semester.addedCount', { count: addedCount }));
  }

  /** From the picker's "Can't find it?" link: close the catalogue, then open the custom form. */
  function customFromPicker() {
    if (addingId) return;
    setPickerOpen(false);
    openForm('new');
  }

  function openForm(course: FormState) {
    if (!isAcademicSession(academicSession)) { setActionError(t('semester.sessionFormat')); return; }
    setForm(course); setName(typeof course === 'object' && course ? course.course_name : '');
    setCode(typeof course === 'object' && course ? course.course_code ?? '' : '');
    setCredits(typeof course === 'object' && course ? course.credit_hours?.toString() ?? '' : '');
    setFieldError(null); setActionError(null);
  }

  async function saveForm() {
    if (!userId || !form || busy) return;
    const cleanedName = name.trim();
    const parsedCredits = parseCreditHours(credits);
    if (!cleanedName) { setFieldError('name'); return; }
    if (parsedCredits === undefined) { setFieldError('credits'); return; }
    setFieldError(null); setActionError(null); setBusy(true);
    try {
      const fields = { course_code: code.trim() || null, course_name: cleanedName, credit_hours: parsedCredits };
      if (form === 'new') {
        const { error } = await supabase.from('student_semester_courses').insert({
          user_id: userId, academic_session: academicSession.trim(), semester,
          catalog_course_id: null, ...fields, is_custom: true,
        });
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from('student_semester_courses').update(fields)
          .eq('id', form.id).eq('user_id', userId).select('id').maybeSingle();
        if (error || !data) throw error ?? new Error('not found');
      }
      setForm(null); showToast(t(form === 'new' ? 'semester.subjectSaved' : 'semester.subjectUpdated'));
      await loadSelected(true);
    } catch { setActionError(t('semester.saveError')); }
    finally { setBusy(false); }
  }

  async function deleteCourse() {
    if (!userId || !confirm || busy) return;
    setBusy(true); setActionError(null);
    try {
      const { data, error } = await supabase.from('student_semester_courses').delete()
        .eq('id', confirm.id).eq('user_id', userId).select('id').maybeSingle();
      if (error || !data) throw error ?? new Error('not found');
      setConfirm(null); showToast(t('semester.subjectDeleted'));
      await loadSelected(true);
    } catch { setActionError(t('semester.deleteError')); }
    finally { setBusy(false); }
  }

  const validSession = isAcademicSession(academicSession);
  const termLine = validSession ? t('studies.semesterLabel', { session: academicSession.trim(), semester }) : t('timetable.chooseTerm');
  const countLine = `${selected.length === 1 ? t('semester.subjectsOne') : t('semester.subjectsMany', { count: selected.length })} · ${t('semester.creditsTotal', { count: summary.knownTotal })}`;
  const card = [styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }];
  const isSelected = (course: CatalogCourse) => selected.some((row) => row.catalog_course_id === course.id);

  return <View style={[styles.fill, { backgroundColor: tokens.screenBackground }]}>
    <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.space4, paddingBottom: insets.bottom + spacing.space8 }]} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { void loadSelected(true); }} tintColor={tokens.brandCyan} colors={[tokens.brandBlue]} />} keyboardShouldPersistTaps="handled">
      <View style={styles.topRow}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={() => router.back()} style={styles.back}><Ionicons name="arrow-back" size={22} color={tokens.screenText} /></Pressable>
        {/* Custom subjects are a quiet text action; Add subject is the one main button (2026-12-06). */}
        {catalogue && <Pressable testID="semester-add-custom" accessibilityRole="button" accessibilityLabel={t('semester.addCustom')} accessibilityState={{ disabled: !validSession }} disabled={!validSession} onPress={() => openForm('new')}
          style={({ pressed }) => [styles.textAction, (pressed || !validSession) && styles.dimmed]}>
          <Ionicons name="create-outline" size={18} color={tokens.pageAccent} /><Text style={[styles.textActionLabel, { color: tokens.pageAccent }]}>{t('semester.customShort')}</Text>
        </Pressable>}
      </View>
      <View style={styles.titleBlock}>
        <Text style={[styles.title, { color: tokens.screenText }]} accessibilityRole="header">{t('semester.title')}</Text>
        <Pressable testID="semester-term" accessibilityRole="button" accessibilityLabel={`${t('timetable.termTitle')}: ${termLine}`} onPress={() => setTermOpen(true)} hitSlop={6}
          style={({ pressed }) => [styles.termRow, pressed && styles.dimmed]}>
          <Text style={[styles.termText, { color: validSession ? tokens.mutedText : tokens.pageAccent }]}>{termLine}</Text>
          <Ionicons name="chevron-down" size={16} color={validSession ? tokens.mutedText : tokens.pageAccent} />
        </Pressable>
        {validSession && state === 'ready' && <Text testID="semester-count" style={[styles.countText, { color: tokens.screenText }]}>{countLine}</Text>}
        {validSession && state === 'ready' && summary.unknownCount > 0 && <Text style={[styles.small, { color: tokens.mutedText }]}>{t('semester.unknownCredits', { count: summary.unknownCount })}</Text>}
        {validSession && state === 'ready' && summary.knownTotal > 19 && <View style={styles.notice}><Ionicons name="alert-circle-outline" size={18} color={tokens.cardWarningText} /><Text style={[styles.small, styles.noticeText, { color: tokens.cardWarningText }]}>{t('semester.overNineteen')}</Text></View>}
      </View>
      {actionError && !pickerOpen && !form && !confirm && <Text style={[styles.error, { color: tokens.errorText }]} accessibilityRole="alert">{actionError}</Text>}
      {state === 'error' ? <View style={card}><Text style={[styles.muted, { color: tokens.cardText }]}>{t('semester.loadError')}</Text><PrimaryButton onPress={() => { if (initializationError) { setInitialized(false); setInitializationError(false); setState('loading'); setInitializationAttempt((count) => count + 1); } else void loadSelected(); }}>{t('semester.retry')}</PrimaryButton></View>
        : !initialized || state === 'loading' ? <View style={card}><ActivityIndicator color={tokens.brandCyan} /><Text style={[styles.muted, { color: tokens.cardMutedText }]}>{t('semester.loading')}</Text></View>
          : !validSession ? <Pressable onPress={() => setTermOpen(true)} style={card}><Ionicons name="calendar-outline" size={28} color={tokens.brandCyan} /><Text style={[styles.muted, { color: tokens.cardMutedText }]}>{t('semester.chooseSession')}</Text></Pressable>
            : !selected.length ? <View style={card}><Ionicons name="book-outline" size={28} color={tokens.brandCyan} /><Text style={[styles.muted, { color: tokens.cardMutedText }]}>{t('semester.empty')}</Text></View>
              : <View testID="semester-list" style={[styles.list, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
                {/* One short line per subject; delete lives in the subject's sheet. */}
                {selected.map((course, index) => <Pressable key={course.id} accessibilityRole="button" accessibilityLabel={t('semester.openSubject', { name: course.course_name })} onPress={() => openForm(course)}
                  style={({ pressed }) => [styles.subjectRow, index > 0 && { borderTopWidth: 1, borderTopColor: tokens.border }, pressed && { backgroundColor: tokens.cardElevated }]}>
                  <View style={[styles.codeDot, { backgroundColor: courseColour(course, mode).edge }]} />
                  <View style={styles.subjectMain}>
                    <Text numberOfLines={1} style={[styles.subjectName, { color: tokens.cardText }]}>{course.course_name}</Text>
                    <Text numberOfLines={1} style={[styles.small, { color: course.course_code ? courseColour(course, mode).text : tokens.cardMutedText, fontWeight: '600' }]}>{course.course_code ?? t('semester.custom')}</Text>
                  </View>
                  <Text style={[styles.creditText, { color: tokens.cardMutedText }]}>{course.credit_hours === null ? '—' : t('semester.creditsShort', { count: course.credit_hours })}</Text>
                  <Ionicons name="chevron-forward" size={18} color={tokens.cardMutedText} />
                </Pressable>)}
              </View>}
      {state !== 'error' && <AppButton testID="semester-add" icon="add" label={t('semester.add')} disabled={!validSession} onPress={() => { if (catalogue) void openCatalog(); else openForm('new'); }} />}
      <View style={styles.notice}><Ionicons name="information-circle-outline" size={19} color={tokens.mutedText} /><Text style={[styles.small, styles.noticeText, { color: tokens.mutedText }]}>{t(catalogue ? 'semester.helper' : 'semester.helperOwn')}</Text></View>
    </ScrollView>

    <FinanceToast testID="semester-toast" toast={toast} onDone={() => setToast(null)} />

    {/* Session and semester live in a sheet behind the one-line summary, as on My timetable. */}
    <Modal visible={termOpen} transparent animationType="slide" onRequestClose={() => setTermOpen(false)}><View style={styles.modalRoot}>
      <Pressable style={[styles.scrim, { backgroundColor: tokens.modalScrim }]} accessibilityLabel={t('timetable.termDone')} onPress={() => setTermOpen(false)} />
      <View testID="semester-term-sheet" accessibilityViewIsModal aria-modal style={[styles.sheet, { backgroundColor: tokens.cardBackground, borderColor: tokens.border, paddingBottom: insets.bottom + spacing.space5 }]}>
        <View style={[styles.handle, { backgroundColor: tokens.border }]} />
        <Text accessibilityRole="header" style={[styles.cardTitle, { color: tokens.cardText }]}>{t('timetable.termTitle')}</Text>
        {sessionOptions.length ? <SelectionField label={t('semester.session')} value={academicSession || null} placeholder={t('semester.sessionPlaceholder')} options={sessionOptions} onSelect={setAcademicSession} labelOnCard />
          : <><ExpenseTextField label={t('semester.sessionManual')} value={academicSession} onChangeText={setAcademicSession} placeholder="2026/2027" maxLength={9} /><Text style={[styles.muted, { color: tokens.cardMutedText }]}>{t('semester.sessionManualHint')}</Text></>}
        <SelectionField label={t('semester.semester')} value={String(semester)} placeholder={t('semester.semester1')} options={[{ id: '1', label: t('semester.semester1') }, { id: '2', label: t('semester.semester2') }]} onSelect={(id) => setSemester(Number(id) as Semester)} labelOnCard />
        <AppButton label={t('timetable.termDone')} onPress={() => setTermOpen(false)} />
      </View>
    </View></Modal>

    {/* Full-screen catalogue: search pinned at the top, the list ends above the keyboard so every result can be tapped. */}
    <Modal visible={pickerOpen} animationType="slide" onRequestClose={closePicker}>
      <KeyboardAvoidingView behavior="padding" style={[styles.fill, { backgroundColor: tokens.screenBackground, paddingTop: insets.top + spacing.space2 }]}>
        <View style={styles.pickerHead}>
          <View style={styles.modalHeader}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('semester.close')} onPress={closePicker} style={styles.close}><Ionicons name="close" size={24} color={tokens.screenText} /></Pressable>
            <Text accessibilityRole="header" style={[styles.pickerTitle, { color: tokens.screenText }]}>{t('semester.pickerTitle')}</Text>
            <Pressable testID="semester-picker-done" accessibilityRole="button" onPress={closePicker} style={({ pressed }) => [styles.textAction, pressed && styles.dimmed]}>
              <Text style={[styles.textActionLabel, { color: tokens.pageAccent }]}>{addedCount ? t('semester.doneCount', { count: addedCount }) : t('semester.done')}</Text>
            </Pressable>
          </View>
          <Text style={[styles.small, { color: tokens.mutedText }]}>{t('semester.catalogTitle')}</Text>
          <ExpenseTextField label={t('semester.search')} value={search} onChangeText={setSearch} placeholder={t('semester.searchPlaceholder')} autoCapitalize="none" returnKeyType="search" autoFocus={Platform.OS !== 'web'} />
          {actionError && <Text style={[styles.error, { color: tokens.errorText }]} accessibilityRole="alert">{actionError}</Text>}
          {catalogState === 'ready' && catalog.length > 0 && <Text testID="semester-showing" style={[styles.small, { color: tokens.mutedText }]}>{t('semester.showing', { shown: filtered.length, total: catalog.length })}</Text>}
        </View>
        {catalogState === 'loading' ? <ActivityIndicator style={styles.pickerState} color={tokens.brandCyan} />
          : catalogState === 'error' ? <View style={[styles.pickerHead, styles.pickerState]}><Text style={[styles.muted, { color: tokens.screenText }]}>{t('semester.catalogError')}</Text><PrimaryButton onPress={() => { void openCatalog(); }}>{t('semester.retry')}</PrimaryButton></View>
            : <FlatList data={filtered} keyExtractor={(course) => course.id} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" style={styles.fill}
              contentContainerStyle={[styles.pickerList, { paddingBottom: insets.bottom + spacing.space6 }]}
              ListEmptyComponent={<Text style={[styles.muted, { color: tokens.mutedText }]}>{t(catalog.length ? 'semester.searchEmpty' : 'semester.catalogEmpty')}</Text>}
              ListFooterComponent={<Pressable testID="semester-picker-custom" accessibilityRole="button" accessibilityLabel={t('semester.addCustom')} onPress={customFromPicker} style={({ pressed }) => [styles.footerLink, pressed && styles.dimmed]}>
                <Text style={[styles.muted, { color: tokens.mutedText }]}>{t('semester.cantFind')}</Text><Text style={[styles.textActionLabel, { color: tokens.pageAccent }]}>{t('semester.addCustom')}</Text>
              </Pressable>}
              renderItem={({ item: course }) => {
                const added = isSelected(course);
                const adding = addingId === course.id;
                return <Pressable accessibilityRole="button" accessibilityLabel={t('semester.subjectPicker', { code: course.course_code, name: course.course_name })} accessibilityState={{ disabled: added || addingId !== null, busy: adding }} disabled={addingId !== null} onPress={() => { void selectCatalog(course); }}
                  style={({ pressed }) => [styles.catalogRow, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }, pressed && !added && { backgroundColor: tokens.cardElevated }]}>
                  <View style={styles.subjectMain}>
                    <Text style={[styles.catalogCode, { color: tokens.pageAccent }]}>{course.course_code}</Text>
                    <Text numberOfLines={2} style={[styles.subjectName, { color: tokens.cardText }]}>{course.course_name}</Text>
                    <Text numberOfLines={1} style={[styles.small, { color: tokens.cardMutedText }]}>{course.campus ? t('semester.campus', { campus: course.campus }) + ' · ' : ''}{course.credit_hours === null ? t('semester.creditsUnknown') : t('semester.credits', { count: course.credit_hours })}</Text>
                  </View>
                  {adding ? <ActivityIndicator color={tokens.brandCyan} />
                    : added ? <View style={styles.addedTag}><Ionicons name="checkmark-circle" size={18} color={tokens.successText} /><Text style={[styles.tagText, { color: tokens.successText }]}>{t('semester.added')}</Text></View>
                      : <View style={[styles.addTag, { borderColor: tokens.pageAccent }]}><Ionicons name="add" size={16} color={tokens.pageAccent} /><Text style={[styles.tagText, { color: tokens.pageAccent }]}>{t('semester.addOne')}</Text></View>}
                </Pressable>;
              }} />}
      </KeyboardAvoidingView>
    </Modal>

    <Modal visible={form !== null} transparent animationType="slide" onRequestClose={() => { if (!busy) setForm(null); }}><KeyboardAvoidingView behavior="padding" style={styles.modalRoot}><Pressable style={[styles.scrim, { backgroundColor: tokens.modalScrim }]} disabled={busy} onPress={() => setForm(null)} /><View style={[styles.sheet, { backgroundColor: tokens.cardBackground, borderColor: tokens.border, paddingBottom: Math.max(insets.bottom, spacing.space4) }]}>
      <View style={styles.modalHeader}><Text style={[styles.cardTitle, { color: tokens.cardText }]}>{t(form === 'new' ? 'semester.addCustom' : 'semester.edit')}</Text><Pressable accessibilityRole="button" accessibilityLabel={t('semester.close')} onPress={() => setForm(null)} style={styles.close}><Ionicons name="close" size={23} color={tokens.cardText} /></Pressable></View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.formFields}>
        <ExpenseTextField label={t('semester.subjectName')} value={name} onChangeText={setName} placeholder={t('semester.subjectNamePlaceholder')} error={fieldError === 'name' ? t('semester.nameRequired') : undefined} maxLength={200} />
        <ExpenseTextField label={t('semester.codeOptional')} value={code} onChangeText={setCode} placeholder={t('semester.codePlaceholder')} maxLength={40} />
        <ExpenseTextField label={t('semester.creditsOptional')} value={credits} onChangeText={setCredits} placeholder={t('semester.creditsPlaceholder')} keyboardType="number-pad" error={fieldError === 'credits' ? t('semester.creditsInvalid') : undefined} maxLength={5} />
        {actionError && <Text style={[styles.error, { color: tokens.cardErrorText }]} accessibilityRole="alert">{actionError}</Text>}
        <PrimaryButton onPress={() => { void saveForm(); }} loading={busy}>{busy ? t('semester.saving') : t('semester.save')}</PrimaryButton>
        {form !== null && form !== 'new' && <AppButton testID="semester-delete" variant="danger" icon="trash-outline" label={t('semester.delete')} disabled={busy} onPress={() => { const course = form; setForm(null); setActionError(null); setConfirm(course); }} />}
      </ScrollView>
    </View></KeyboardAvoidingView></Modal>
    <Modal visible={confirm !== null} transparent animationType="fade" onRequestClose={() => { if (!busy) setConfirm(null); }}><View style={styles.dialogRoot}><Pressable style={[styles.scrim, { backgroundColor: tokens.modalScrim }]} disabled={busy} onPress={() => setConfirm(null)} /><View style={[styles.dialog, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]} accessibilityViewIsModal>
      <Text style={[styles.cardTitle, { color: tokens.cardText }]}>{t('semester.deleteConfirm')}</Text><Text style={[styles.muted, { color: tokens.cardMutedText }]}>{t('semester.deleteBody', { name: confirm?.course_name ?? '' })}</Text>
      {actionError && <Text style={[styles.error, { color: tokens.cardErrorText }]} accessibilityRole="alert">{actionError}</Text>}
      <View style={styles.dialogActions}><Pressable accessibilityRole="button" disabled={busy} onPress={() => setConfirm(null)} style={[styles.dialogButton, { backgroundColor: tokens.cardElevated }]}><Text style={[styles.secondaryText, { color: tokens.cardText }]}>{t('semester.cancel')}</Text></Pressable><Pressable accessibilityRole="button" disabled={busy} onPress={() => { void deleteCourse(); }} style={[styles.dialogButton, { backgroundColor: tokens.destructiveBackground }]}>{busy ? <ActivityIndicator color={tokens.destructiveForeground} /> : <Text style={[styles.secondaryText, { color: tokens.destructiveForeground }]}>{t('semester.delete')}</Text>}</Pressable></View>
    </View></View></Modal>
  </View>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 }, content: { width: '100%', maxWidth: 568, alignSelf: 'center', paddingHorizontal: spacing.space6, gap: spacing.space4 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { width: 44, height: 44, justifyContent: 'center' },
  textAction: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.space1, paddingHorizontal: spacing.space2 },
  textActionLabel: { ...typography.body, fontWeight: '600' }, dimmed: { opacity: 0.5 },
  titleBlock: { gap: spacing.space1 }, title: { ...typography.screenTitle },
  termRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space1, alignSelf: 'flex-start', minHeight: 32 }, termText: { ...typography.body, fontWeight: '500' },
  countText: { ...typography.body, fontWeight: '600', marginTop: spacing.space1 },
  card: { borderRadius: radius.radiusLg, borderWidth: 1, padding: spacing.space5, gap: spacing.space3 },
  cardTitle: { ...typography.sectionTitle, flex: 1 }, muted: { ...typography.body, lineHeight: 22 }, small: { ...typography.label, lineHeight: 19 },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.space2 }, noticeText: { flex: 1 }, error: { ...typography.label },
  list: { borderRadius: radius.radiusLg, borderWidth: 1, overflow: 'hidden' },
  subjectRow: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: spacing.space3, paddingHorizontal: spacing.space4, paddingVertical: spacing.space2 },
  codeDot: { width: 8, height: 8, borderRadius: 4 },
  subjectMain: { flex: 1, gap: 2 }, subjectName: { ...typography.body, fontWeight: '600', lineHeight: 21 },
  creditText: { ...typography.label, fontWeight: '600' },
  modalRoot: { flex: 1, justifyContent: 'flex-end' }, scrim: { ...StyleSheet.absoluteFill },
  sheet: { maxHeight: '90%', borderTopLeftRadius: radius.radiusLg, borderTopRightRadius: radius.radiusLg, borderWidth: 1, paddingHorizontal: spacing.space5, paddingTop: spacing.space4, gap: spacing.space4 },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.space2 }, close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pickerHead: { width: '100%', maxWidth: 568, alignSelf: 'center', paddingHorizontal: spacing.space5, gap: spacing.space3, paddingBottom: spacing.space3 },
  pickerTitle: { ...typography.sectionTitle, flex: 1, textAlign: 'center' }, pickerState: { marginTop: spacing.space6 },
  pickerList: { width: '100%', maxWidth: 568, alignSelf: 'center', paddingHorizontal: spacing.space5, gap: spacing.space2 },
  catalogRow: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: spacing.space3, borderWidth: 1, borderRadius: radius.radiusMd, paddingHorizontal: spacing.space4, paddingVertical: spacing.space3 },
  catalogCode: { ...typography.label, fontWeight: '700' },
  addTag: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 2, borderWidth: 1, borderRadius: radius.radiusFull, paddingHorizontal: spacing.space3 },
  addedTag: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: spacing.space1 }, tagText: { ...typography.label, fontWeight: '700' },
  footerLink: { minHeight: 56, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: spacing.space2, marginTop: spacing.space2 },
  formFields: { gap: spacing.space4, paddingBottom: spacing.space4 },
  dialogRoot: { flex: 1, justifyContent: 'center', padding: spacing.space5 }, dialog: { width: '100%', maxWidth: 420, alignSelf: 'center', borderRadius: radius.radiusLg, borderWidth: 1, padding: spacing.space5, gap: spacing.space4 }, dialogActions: { flexDirection: 'row', gap: spacing.space3 }, dialogButton: { flex: 1, minHeight: 50, borderRadius: radius.radiusMd, alignItems: 'center', justifyContent: 'center' }, secondaryText: { ...typography.body, fontWeight: '700' },
});
