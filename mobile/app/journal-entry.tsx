import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import type { ComponentProps } from 'react';
import { useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { buttonColors, buttonStyle } from '@/components/AppButton';
import { Text, TextInput } from '@/components/AppText';
import { PrimaryButton } from '@/components/auth/PrimaryButton';
import { JOURNAL_CATEGORY_COLOUR, JOURNAL_CATEGORY_ICON } from '@/components/mind/journalCategories';
import { JournalSticker } from '@/components/mind/JournalSticker';
import { NotebookPage } from '@/components/mind/NotebookPage';
import { SelectionField } from '@/components/profile/SelectionField';
import { ExpenseDatePicker } from '@/components/wallet/ExpenseDatePicker';
import type { TranslationKey } from '@/constants/i18n';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { isValidISODate, localDateISO } from '@/lib/expenseForm';
import {
  addSticker, addTextBox, bringToFront, countStickers, countTextBoxes, draftFromEntry, emptyDraft, JOURNAL_CATEGORIES, MAX_CATEGORY_LABEL,
  MAX_PAGE_STICKERS, MAX_SCALE, MAX_TEXT_BOX, MAX_TEXT_BOXES, MAX_TITLE, MIN_SCALE, placeItem, removeItem, setItemText, STICKER_IDS, validateDraft,
} from '@/lib/journal';
import type { JournalDraft, JournalErrors, PageItem, PageLayout } from '@/lib/journal';
import { deleteJournalEntry, loadJournalEntry, saveJournalEntry } from '@/lib/journalData';
import { useAuth } from '@/providers/AuthProvider';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

type IconName = ComponentProps<typeof Ionicons>['name'];
const pad = (value: number) => String(value).padStart(2, '0');
const hourOptions = Array.from({ length: 24 }, (_, i) => ({ id: pad(i), label: pad(i) }));
const minuteOptions = Array.from({ length: 60 }, (_, i) => ({ id: pad(i), label: pad(i) }));
const SCALE_STEP = 1.15;
const TURN_STEP = Math.PI / 12;
const newItemId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/**
 * Write or edit a journal entry (2026-12-08; scrapbook page the same day, owner decision). A compact card holds the
 * date and time, an optional title and the category; below it is one lined notebook page where text boxes and up to
 * 12 stickers are dragged, pinched and turned. A chosen item gets a toolbar (smaller, bigger, turn, to front, edit,
 * remove), which is also the way to arrange the page without gestures. Editing adds Delete, confirmed in place.
 * Saving returns to the Journal list, which shows a toast. Opened with `id` to edit; without it to write a new entry.
 */
export default function JournalEntryScreen() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const { tokens } = useAppearance();
  const { language, t } = useI18n();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const entryId = typeof id === 'string' && id.length > 0 ? id : null;
  const editing = entryId !== null;
  const [draft, setDraft] = useState<JournalDraft>(() => emptyDraft());
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error' | 'missing'>(editing ? 'loading' : 'ready');
  const [errors, setErrors] = useState<JournalErrors>({});
  const [timeOpen, setTimeOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // A saved entry opens to read (view); Edit shows the tools. Back from editing returns to the saved version.
  const [mode, setMode] = useState<'view' | 'edit'>(editing ? 'view' : 'edit');
  const [original, setOriginal] = useState<JournalDraft | null>(null);
  const [pageWidth, setPageWidth] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  const [trayOpen, setTrayOpen] = useState(false);
  const [textEdit, setTextEdit] = useState<{ id: string | null; text: string } | null>(null);

  useEffect(() => {
    if (!entryId || !userId) return;
    let active = true;
    loadJournalEntry(userId, entryId).then((entry) => {
      if (!active) return;
      if (!entry) { setLoadState('missing'); return; }
      const loaded = draftFromEntry(entry);
      setDraft(loaded); setOriginal(loaded); setMode('view'); setLoadState('ready');
    }).catch(() => { if (active) setLoadState('error'); });
    return () => { active = false; };
  }, [entryId, userId, attempt]);

  // Without a session (should not happen behind the auth guard) an edit cannot load.
  const shownState = entryId && !userId ? 'error' : loadState;
  const viewing = editing && mode === 'view';
  const locale = language === 'ms' ? 'ms-MY' : 'en-MY';
  const whenLabel = Number.isNaN(draft.entryAt.getTime()) ? '' : `${new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(draft.entryAt)} · ${new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(draft.entryAt)}`;
  const categoryName = draft.category === 'other' ? draft.categoryLabel.trim() || t('journal.cat.other') : t(`journal.cat.${draft.category}`);
  function goBack() {
    if (editing && mode === 'edit' && original) {
      setDraft(original); setErrors({}); setSaveError(false); setSelectedId(null); setConfirmDelete(false); setMode('view');
      return;
    }
    router.back();
  }
  // Android's back button does the same as the top-bar back while a saved entry is being edited: back to reading it.
  const editingSaved = editing && mode === 'edit' && original !== null;
  useEffect(() => {
    if (!editingSaved) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setDraft(original); setErrors({}); setSaveError(false); setSelectedId(null); setConfirmDelete(false); setMode('view');
      return true;
    });
    return () => subscription.remove();
  }, [editingSaved, original]);
  const update = (patch: Partial<JournalDraft>) => setDraft((current) => ({ ...current, ...patch }));
  const changePage = (change: (layout: PageLayout) => PageLayout) => {
    setDraft((current) => ({ ...current, layout: change(current.layout) }));
    setErrors((current) => ({ ...current, body: undefined }));
  };
  const busy = saving || deleting;
  const at = draft.entryAt;
  const validDate = !Number.isNaN(at.getTime());
  const date = validDate ? localDateISO(at) : '';
  const hour = validDate ? pad(at.getHours()) : '00';
  const minute = validDate ? pad(at.getMinutes()) : '00';
  const setParts = (nextDate: string, nextHour: string, nextMinute: string) => {
    if (!isValidISODate(nextDate)) return;
    const [y, m, d] = nextDate.split('-').map(Number);
    update({ entryAt: new Date(y, m - 1, d, Number(nextHour), Number(nextMinute)) });
    setErrors((current) => ({ ...current, entryAt: undefined }));
  };
  const selected = draft.layout.items.find((item) => item.id === selectedId) ?? null;
  const stickerCount = countStickers(draft.layout);
  const textCount = countTextBoxes(draft.layout);
  const stickerName = (sticker: string) => t(`journal.sticker.${sticker}` as TranslationKey);
  const itemLabel = (item: PageItem) => item.kind === 'sticker' ? t('journal.stickerItem', { name: stickerName(item.sticker) }) : t('journal.textItem', { text: item.text.slice(0, 60) });

  function openText(item: PageItem | null) {
    if (item && item.kind !== 'text') return;
    setTextEdit({ id: item?.id ?? null, text: item?.text ?? '' });
  }
  function finishText() {
    if (!textEdit) return;
    if (textEdit.id) changePage((layout) => setItemText(layout, textEdit.id as string, textEdit.text));
    else if (textEdit.text.trim()) { const itemId = newItemId(); changePage((layout) => addTextBox(layout, textEdit.text, itemId)); setSelectedId(itemId); }
    setTextEdit(null);
  }
  function chooseSticker(sticker: string) {
    const itemId = newItemId();
    changePage((layout) => addSticker(layout, sticker, itemId));
    setSelectedId(itemId); setTrayOpen(false);
  }

  async function save() {
    if (busy) return;
    const next = validateDraft(draft);
    setErrors(next); setSaveError(false);
    if (Object.keys(next).length) return;
    if (!userId) { setSaveError(true); return; }
    setSaving(true);
    try {
      await saveJournalEntry(userId, draft, entryId ?? undefined);
      router.dismissTo({ pathname: '/journal', params: { result: editing ? 'updated' : 'saved' } });
    } catch { setSaveError(true); }
    finally { setSaving(false); }
  }

  async function remove() {
    if (!entryId || !userId || busy) return;
    setDeleting(true); setDeleteError(false);
    try {
      await deleteJournalEntry(userId, entryId);
      router.dismissTo({ pathname: '/journal', params: { result: 'deleted' } });
    } catch { setDeleteError(true); }
    finally { setDeleting(false); }
  }

  const errorText = (key: TranslationKey) => <Text style={[styles.error, { color: tokens.cardErrorText }]} accessibilityRole="alert">{t(key)}</Text>;
  const card = [styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }];
  const tool = (key: string, icon: IconName, label: string, onPress: () => void, danger = false, disabled = false) => (
    <Pressable key={key} testID={`page-tool-${key}`} accessibilityRole="button" accessibilityLabel={label} disabled={disabled || busy} onPress={onPress}
      style={({ pressed }) => [styles.tool, disabled && styles.disabled, pressed && { backgroundColor: tokens.cardElevated }]}>
      <Ionicons name={icon} size={20} color={danger ? tokens.cardErrorText : tokens.brandBlue} />
    </Pressable>);
  const divider = (key: string) => <View key={key} style={[styles.divider, { backgroundColor: tokens.border }]} />;
  // The sheet rises above the keyboard on iOS (Android resizes the window itself), as on Add task.
  const sheet = (testID: string, onClose: () => void, children: React.ReactNode) => <KeyboardAvoidingView style={styles.sheetRoot} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <Pressable style={[styles.scrim, { backgroundColor: tokens.modalScrim }]} onPress={onClose} accessibilityLabel={t('mind.cancel')} />
    <View testID={testID} style={[styles.sheet, { backgroundColor: tokens.cardBackground, borderColor: tokens.border, paddingBottom: Math.max(insets.bottom, spacing.space4) }]} accessibilityViewIsModal>
      <View style={[styles.handle, { backgroundColor: tokens.sheetHandle }]} />
      {children}
    </View>
  </KeyboardAvoidingView>;

  return <View style={[styles.root, { backgroundColor: tokens.screenBackground }]}>
    <View style={[styles.topBar, { paddingTop: insets.top + spacing.space2 }]}>
      <Pressable testID="journal-entry-back" onPress={goBack} disabled={busy} accessibilityRole="button" accessibilityLabel={t('common.back')} style={styles.back}>
        <Ionicons name="arrow-back" size={22} color={tokens.screenText} />
      </Pressable>
      <Text accessibilityRole="header" numberOfLines={1} style={[styles.heading, { color: tokens.screenText }]}>{viewing ? '' : t(editing ? 'journal.editTitle' : 'journal.newTitle')}</Text>
      {viewing && shownState === 'ready' && <Pressable testID="journal-view-edit" accessibilityRole="button" accessibilityLabel={t('journal.editTitle')} onPress={() => setMode('edit')}
        style={({ pressed }) => [styles.editButton, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }, pressed && styles.pressed]}>
        <Ionicons name="create-outline" size={18} color={tokens.brandBlue} />
        <Text style={[styles.editText, { color: tokens.brandBlue }]}>{t('journal.edit')}</Text>
      </Pressable>}
    </View>
    {shownState !== 'ready' ? <View style={styles.content}>
      <View style={card}>
        {shownState === 'loading' ? <ActivityIndicator size="large" color={tokens.pageAccent} />
          : <>
            <Text style={[styles.body, { color: tokens.cardText }]}>{t(shownState === 'missing' ? 'journal.notFound' : 'journal.loadError')}</Text>
            {shownState === 'error' && <PrimaryButton onPress={() => { setLoadState('loading'); setAttempt((value) => value + 1); }}>{t('mind.retry')}</PrimaryButton>}
          </>}
      </View>
    </View> : viewing ? <ScrollView testID="journal-view" contentContainerStyle={[styles.content, styles.viewContent]}>
      {/* Reading a saved entry: just the page, no tools (owner request 2026-12-08). Edit is in the top bar. */}
      <Text style={[styles.viewDate, { color: tokens.mutedText }]}>{whenLabel}</Text>
      {!!draft.title.trim() && <Text accessibilityRole="header" style={[styles.viewTitle, { color: tokens.screenText }]}>{draft.title.trim()}</Text>}
      <View style={[styles.viewChip, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
        <Ionicons name={JOURNAL_CATEGORY_ICON[draft.category]} size={14} color={JOURNAL_CATEGORY_COLOUR[draft.category]} />
        <Text style={[styles.viewChipText, { color: tokens.cardText }]}>{categoryName}</Text>
      </View>
      <View style={styles.pageWrap} onLayout={(event) => setPageWidth(Math.round(event.nativeEvent.layout.width))}>
        {pageWidth > 0 && <NotebookPage testID="journal-view-page" layout={draft.layout} width={pageWidth} />}
      </View>
    </ScrollView> : <ScrollView keyboardShouldPersistTaps="handled" scrollEnabled={!moving} contentContainerStyle={styles.content}>
      {/* 1. The details: when, an optional title, and the category. */}
      <View testID="journal-form" style={card}>
        <View style={styles.pills}>
          <ExpenseDatePicker variant="chip" value={date} onChange={(value) => setParts(value, hour, minute)} label={t('journal.date')} pickerTitle={t('journal.chooseDate')} error={errors.entryAt ? t('journal.dateInvalid') : undefined} />
          <Pressable testID="journal-time-chip" accessibilityRole="button" accessibilityState={{ expanded: timeOpen }} accessibilityLabel={`${t('journal.time')}: ${hour}:${minute}`} onPress={() => setTimeOpen((open) => !open)}
            style={({ pressed }) => [styles.pill, { backgroundColor: tokens.cardElevated, borderColor: timeOpen ? tokens.brandCyan : tokens.border }, pressed && styles.pressed]}>
            <Ionicons name="time-outline" size={16} color={tokens.brandCyan} />
            <Text style={[styles.pillText, { color: tokens.cardText }]}>{`${hour}:${minute}`}</Text>
          </Pressable>
        </View>
        {timeOpen && <View style={styles.timeRow}>
          <View style={styles.timeField}><SelectionField label={t('journal.hour')} value={hour} placeholder="--" options={hourOptions} onSelect={(value) => setParts(date, value, minute)} labelOnCard /></View>
          <View style={styles.timeField}><SelectionField label={t('journal.minute')} value={minute} placeholder="--" options={minuteOptions} onSelect={(value) => setParts(date, hour, value)} labelOnCard /></View>
        </View>}
        <View>
          <TextInput testID="journal-title" value={draft.title} onChangeText={(value) => { update({ title: value }); setErrors((current) => ({ ...current, title: undefined })); }}
            placeholder={t('journal.titlePlaceholder')} placeholderTextColor={tokens.cardMutedText} accessibilityLabel={t('journal.titlePlaceholder')} maxLength={MAX_TITLE} editable={!busy}
            selectionColor={tokens.brandCyan} style={[styles.titleInput, { color: tokens.cardText, borderBottomColor: errors.title ? tokens.cardErrorText : tokens.border }]} />
          {errors.title && errorText('journal.titleTooLong')}
        </View>
        <View role="radiogroup" accessibilityLabel={t('journal.category')}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.categoryRow}>
            {JOURNAL_CATEGORIES.map((option) => {
              const chosen = draft.category === option;
              return <Pressable key={option} testID={`journal-category-${option}`} accessibilityRole="radio" aria-checked={chosen} accessibilityState={{ selected: chosen }} disabled={busy}
                onPress={() => { update({ category: option }); setErrors((current) => ({ ...current, categoryLabel: undefined })); }}
                style={({ pressed }) => [styles.pill, { backgroundColor: chosen ? tokens.brandBlue : tokens.cardElevated, borderColor: chosen ? tokens.brandBlue : tokens.border }, pressed && styles.pressed]}>
                <Ionicons name={JOURNAL_CATEGORY_ICON[option]} size={15} color={chosen ? colors.white : JOURNAL_CATEGORY_COLOUR[option]} />
                <Text numberOfLines={1} style={[styles.pillText, { color: chosen ? colors.white : tokens.cardText }]}>{t(`journal.cat.${option}`)}</Text>
              </Pressable>;
            })}
          </ScrollView>
          {draft.category === 'other' && <View>
            <TextInput testID="journal-category-label" value={draft.categoryLabel} onChangeText={(value) => { update({ categoryLabel: value }); setErrors((current) => ({ ...current, categoryLabel: undefined })); }}
              placeholder={t('journal.otherPlaceholder')} placeholderTextColor={tokens.cardMutedText} accessibilityLabel={t('journal.otherLabel')} maxLength={MAX_CATEGORY_LABEL} editable={!busy}
              selectionColor={tokens.brandCyan} style={[styles.input, { color: tokens.cardText, backgroundColor: tokens.cardElevated, borderColor: errors.categoryLabel ? tokens.cardErrorText : tokens.border }]} />
            {errors.categoryLabel && errorText(errors.categoryLabel === 'tooLong' ? 'journal.labelTooLong' : 'journal.labelRequired')}
          </View>}
        </View>
      </View>

      {/* 2. The notebook page. */}
      <View style={styles.pageWrap} onLayout={(event) => setPageWidth(Math.round(event.nativeEvent.layout.width))}>
        {pageWidth > 0 && <NotebookPage testID="journal-page" layout={draft.layout} width={pageWidth}
          handlers={{ selectedId, onSelect: setSelectedId, onPlace: (itemId, placement) => changePage((layout) => placeItem(layout, itemId, placement)), onEditText: (itemId) => openText(draft.layout.items.find((item) => item.id === itemId) ?? null), itemLabel, onMoving: setMoving, disabled: busy }} />}
        {pageWidth > 0 && !draft.layout.items.length && <View pointerEvents="none" style={styles.pageEmpty}>
          <JournalSticker id="poof-happy" size={64} />
          <Text style={[styles.pageEmptyText, { color: tokens.cardMutedText }]}>{t('journal.pageEmpty')}</Text>
        </View>}
      </View>
      {errors.body && errorText(errors.body === 'tooLong' ? 'journal.bodyTooLong' : 'journal.bodyRequired')}

      {/* 3. Add to the page, or arrange the chosen item. */}
      {/* One bar, grouped: size | turn | layer and edit | remove, then Done (owner request 2026-12-08: tidier tools). */}
      {selected ? <View testID="page-toolbar" style={[styles.toolbar, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
        {tool('smaller', 'remove-outline', t('journal.tool.smaller'), () => changePage((layout) => placeItem(layout, selected.id, { scale: selected.scale / SCALE_STEP })), false, selected.scale <= MIN_SCALE)}
        {tool('bigger', 'add-outline', t('journal.tool.bigger'), () => changePage((layout) => placeItem(layout, selected.id, { scale: selected.scale * SCALE_STEP })), false, selected.scale >= MAX_SCALE)}
        {divider('d1')}
        {tool('turn-left', 'arrow-undo-outline', t('journal.tool.turnLeft'), () => changePage((layout) => placeItem(layout, selected.id, { rotation: selected.rotation - TURN_STEP })))}
        {tool('turn-right', 'arrow-redo-outline', t('journal.tool.turnRight'), () => changePage((layout) => placeItem(layout, selected.id, { rotation: selected.rotation + TURN_STEP })))}
        {divider('d2')}
        {tool('front', 'layers-outline', t('journal.tool.front'), () => changePage((layout) => bringToFront(layout, selected.id)))}
        {selected.kind === 'text' && tool('edit', 'create-outline', t('journal.tool.edit'), () => openText(selected))}
        {divider('d3')}
        {tool('remove', 'trash-outline', t('journal.tool.remove'), () => { changePage((layout) => removeItem(layout, selected.id)); setSelectedId(null); }, true)}
        <Pressable testID="page-tool-done" accessibilityRole="button" accessibilityLabel={t('journal.tool.done')} disabled={busy} onPress={() => setSelectedId(null)} style={({ pressed }) => [styles.tool, pressed && styles.pressed]}>
          <View style={[styles.doneDot, { backgroundColor: tokens.brandBlue }]}><Ionicons name="checkmark" size={18} color={colors.white} /></View>
        </Pressable>
      </View> : <View style={styles.addRow}>
        <Pressable testID="page-add-text" accessibilityRole="button" disabled={busy || textCount >= MAX_TEXT_BOXES} onPress={() => openText(null)}
          style={({ pressed }) => [styles.addButton, buttonStyle('secondary', tokens, true), textCount >= MAX_TEXT_BOXES && styles.disabled, pressed && styles.pressed]}>
          <Ionicons name="text-outline" size={18} color={buttonColors('secondary', tokens, true).text} />
          <Text style={[styles.addText, { color: buttonColors('secondary', tokens, true).text }]}>{t('journal.addText')}</Text>
        </Pressable>
        <Pressable testID="page-add-sticker" accessibilityRole="button" disabled={busy || stickerCount >= MAX_PAGE_STICKERS} onPress={() => setTrayOpen(true)}
          style={({ pressed }) => [styles.addButton, buttonStyle('secondary', tokens, true), stickerCount >= MAX_PAGE_STICKERS && styles.disabled, pressed && styles.pressed]}>
          <Ionicons name="happy-outline" size={18} color={buttonColors('secondary', tokens, true).text} />
          <Text style={[styles.addText, { color: buttonColors('secondary', tokens, true).text }]}>{t('journal.addSticker', { count: stickerCount, max: MAX_PAGE_STICKERS })}</Text>
        </Pressable>
      </View>}
      <Text style={[styles.hint, { color: tokens.mutedText }]}>{t('journal.pageHint')}</Text>

      {saveError && errorText('journal.saveError')}
      <View testID="journal-save" style={styles.save}><PrimaryButton onPress={() => { void save(); }} loading={saving} disabled={deleting}>{t(saving ? 'journal.saving' : 'journal.save')}</PrimaryButton></View>

      {editing && (confirmDelete ? <View testID="journal-delete-confirm" style={[card, styles.confirm]}>
        <Text style={[styles.confirmTitle, { color: tokens.cardText }]}>{t('journal.deleteConfirm')}</Text>
        <Text style={[styles.body, { color: tokens.cardMutedText }]}>{t('journal.deleteBody')}</Text>
        {deleteError && errorText('journal.deleteError')}
        <View style={styles.dialogActions}>
          <Pressable accessibilityRole="button" disabled={deleting} onPress={() => { setConfirmDelete(false); setDeleteError(false); }} style={[styles.dialogButton, buttonStyle('secondary', tokens)]}>
            <Text style={[styles.dialogLabel, { color: buttonColors('secondary', tokens).text }]}>{t('mind.cancel')}</Text>
          </Pressable>
          <Pressable testID="journal-delete-yes" accessibilityRole="button" accessibilityState={{ disabled: deleting, busy: deleting }} disabled={deleting} onPress={() => { void remove(); }} style={[styles.dialogButton, buttonStyle('dangerFilled', tokens)]}>
            {deleting ? <ActivityIndicator color={buttonColors('dangerFilled', tokens).text} /> : <Text style={[styles.dialogLabel, { color: buttonColors('dangerFilled', tokens).text }]}>{t('mind.delete')}</Text>}
          </Pressable>
        </View>
      </View> : <Pressable testID="journal-delete" accessibilityRole="button" disabled={busy} onPress={() => { setDeleteError(false); setConfirmDelete(true); }} style={({ pressed }) => [styles.quietDelete, pressed && styles.pressed]}>
        <Ionicons name="trash-outline" size={16} color={tokens.cardErrorText} />
        <Text style={[styles.quietDeleteText, { color: tokens.cardErrorText }]}>{t('journal.delete')}</Text>
      </Pressable>)}
    </ScrollView>}

    {/* The sticker tray. */}
    <Modal visible={trayOpen} transparent animationType="slide" onRequestClose={() => setTrayOpen(false)}>
      {sheet('page-sticker-tray', () => setTrayOpen(false), <>
        <Text style={[styles.sheetTitle, { color: tokens.cardText }]}>{t('journal.trayTitle', { count: stickerCount, max: MAX_PAGE_STICKERS })}</Text>
        <View style={styles.tray}>
          {STICKER_IDS.map((sticker) => <Pressable key={sticker} testID={`page-sticker-${sticker}`} accessibilityRole="button" accessibilityLabel={stickerName(sticker)} onPress={() => chooseSticker(sticker)}
            style={({ pressed }) => [styles.trayItem, { backgroundColor: tokens.cardElevated, borderColor: tokens.border }, pressed && styles.pressed]}>
            <JournalSticker id={sticker} size={56} />
          </Pressable>)}
        </View>
      </>)}
    </Modal>

    {/* Writing on the page. */}
    <Modal visible={!!textEdit} transparent animationType="slide" onRequestClose={() => setTextEdit(null)}>
      {sheet('page-text-sheet', () => setTextEdit(null), <>
        <Text style={[styles.sheetTitle, { color: tokens.cardText }]}>{t('journal.textTitle')}</Text>
        <TextInput testID="page-text-input" autoFocus value={textEdit?.text ?? ''} onChangeText={(value) => setTextEdit((current) => current && { ...current, text: value })}
          placeholder={t('journal.bodyPlaceholder')} placeholderTextColor={tokens.cardMutedText} accessibilityLabel={t('journal.bodyLabel')} maxLength={MAX_TEXT_BOX} multiline textAlignVertical="top"
          selectionColor={tokens.brandCyan} style={[styles.textInput, { color: tokens.cardText, backgroundColor: tokens.cardElevated, borderColor: tokens.border }]} />
        <View style={styles.dialogActions}>
          <Pressable accessibilityRole="button" onPress={() => setTextEdit(null)} style={[styles.dialogButton, buttonStyle('secondary', tokens)]}>
            <Text style={[styles.dialogLabel, { color: buttonColors('secondary', tokens).text }]}>{t('mind.cancel')}</Text>
          </Pressable>
          <View testID="page-text-done" style={styles.saveAction}><PrimaryButton onPress={finishText}>{t('journal.tool.done')}</PrimaryButton></View>
        </View>
      </>)}
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: { width: '100%', maxWidth: 568, alignSelf: 'center', paddingHorizontal: spacing.space6, flexDirection: 'row', alignItems: 'center', gap: spacing.space2, paddingBottom: spacing.space2 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -spacing.space3 },
  heading: { ...typography.sectionTitle, flex: 1 },
  content: { paddingHorizontal: spacing.space6, paddingBottom: 112, width: '100%', maxWidth: 568, alignSelf: 'center', gap: spacing.space3 },
  card: { borderWidth: 1, borderRadius: radius.radiusLg, padding: spacing.space4, gap: spacing.space3 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.space2 },
  categoryRow: { gap: spacing.space2 },
  pill: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: spacing.space1, borderWidth: 1, borderRadius: radius.radiusFull, paddingHorizontal: spacing.space3 },
  pillText: { ...typography.label, fontWeight: '600' },
  timeRow: { flexDirection: 'row', gap: spacing.space3 }, timeField: { flex: 1 },
  titleInput: { ...typography.sectionTitle, borderBottomWidth: 1, paddingVertical: spacing.space2 },
  input: { ...typography.body, minHeight: 48, borderWidth: 1, borderRadius: radius.radiusMd, paddingHorizontal: spacing.space4, marginTop: spacing.space2 },
  pageWrap: { width: '100%' },
  viewContent: { gap: spacing.space2 },
  viewDate: { ...typography.label, fontWeight: '600' },
  viewTitle: { ...typography.screenTitle },
  viewChip: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: spacing.space1, borderWidth: 1, borderRadius: radius.radiusFull, paddingHorizontal: spacing.space3, minHeight: 30, marginBottom: spacing.space2 },
  viewChipText: { ...typography.label, fontWeight: '600' },
  editButton: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: spacing.space1, borderWidth: 1, borderRadius: radius.radiusFull, paddingHorizontal: spacing.space4 },
  editText: { ...typography.label, fontWeight: '700' },
  pageEmpty: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: spacing.space2, padding: spacing.space6 },
  pageEmptyText: { ...typography.body, textAlign: 'center' },
  // One rounded bar; buttons share its width (about 38 pt each on a 390 pt phone) and stay 44 pt tall.
  toolbar: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: radius.radiusFull, paddingHorizontal: spacing.space1 },
  tool: { flex: 1, height: 44, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center' },
  divider: { width: 1, height: 22, marginHorizontal: 2 },
  doneDot: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  addRow: { flexDirection: 'row', gap: spacing.space3 },
  addButton: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.space2, paddingHorizontal: spacing.space2 },
  addText: { ...typography.label, fontWeight: '700' },
  hint: { ...typography.label, textAlign: 'center' },
  save: { marginTop: spacing.space2 },
  error: { ...typography.label },
  body: { ...typography.body, lineHeight: 23 },
  confirm: { gap: spacing.space3 }, confirmTitle: { ...typography.sectionTitle },
  dialogActions: { flexDirection: 'row', gap: spacing.space3 }, dialogButton: { flex: 1, minHeight: 50, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.space2 }, dialogLabel: { ...typography.body, fontWeight: '700' },
  saveAction: { flex: 1 },
  quietDelete: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.space2 }, quietDeleteText: { ...typography.body, fontWeight: '600' },
  sheetRoot: { flex: 1, justifyContent: 'flex-end' }, scrim: { ...StyleSheet.absoluteFill },
  sheet: { maxHeight: '88%', width: '100%', maxWidth: 568, alignSelf: 'center', borderWidth: 1, borderTopLeftRadius: radius.radiusLg, borderTopRightRadius: radius.radiusLg, paddingHorizontal: spacing.space5, paddingTop: spacing.space3, gap: spacing.space4 },
  handle: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center' },
  sheetTitle: { ...typography.sectionTitle },
  tray: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.space3, justifyContent: 'center', paddingBottom: spacing.space2 },
  trayItem: { width: 72, height: 72, borderWidth: 1, borderRadius: radius.radiusMd, alignItems: 'center', justifyContent: 'center' },
  textInput: { ...typography.body, lineHeight: 23, minHeight: 160, borderWidth: 1, borderRadius: radius.radiusMd, paddingHorizontal: spacing.space4, paddingVertical: spacing.space3 },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.7 },
});
