import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { useCallback, useRef, useState } from 'react';
import { AccessibilityInfo, Keyboard, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text, TextInput } from '@/components/AppText';
import { financeFontStyle } from '@/components/FinanceNumber';
import { SaveSuccessOverlay } from '@/components/finance/SaveSuccessOverlay';
import type { OverlayPhase } from '@/components/finance/SaveSuccessOverlay';
import { SwipeToSave } from '@/components/finance/SwipeToSave';
import type { SwipeOrigin } from '@/components/finance/SwipeToSave';
import { ExpenseDatePicker } from '@/components/wallet/ExpenseDatePicker';
import { ExpenseTextField } from '@/components/wallet/ExpenseTextField';
import { categoryIcons } from '@/components/wallet/ExpenseHistoryRow';
import { categoryPalette, colors, radius, spacing, typography } from '@/constants/theme';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { EXPENSE_CATEGORIES, isValidISODate, localDateISO, parseExpenseAmount } from '@/lib/expenseForm';
import type { ExpenseCategory } from '@/lib/expenseForm';
import { formatRinggit } from '@/lib/expenseHistory';
import { MAX_PEOPLE, MIN_PEOPLE, assignedCents, equalShares, inferSplitMethod, orderParticipants, splitIssues, toCents } from '@/lib/splitBills';
import type { ShareDraft, SplitBillRecord, SplitMethod } from '@/lib/splitBills';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

// Split bill form (refined 2026-12-06, owner request: the old form was too long). A big amount and the title on top,
// date, category and note as chips, one line per person (name typed in place, share on the right, remove that exact
// person), quick-add chips from earlier bills, and a save bar fixed at the bottom with a one-line summary.
// Saving is the app's slide to save (or "Or tap to save"), as on Add subscription and Manage budget: it validates first,
// then the shared blue overlay shows saving, and success only after `onSave` confirms; `onDone` then leaves the screen.
// The data written and every validation rule are unchanged.

type Person = { key: string; id?: string; name: string; amountText: string; isSelf: boolean; isSettled: boolean; settledAt: string | null };
export type SplitPersonInput = { id?: string; name: string; shareCents: number; isSelf: boolean; isSettled: boolean; settledAt: string | null };
export type SplitBillInput = {
  bill: { title: string; total_amount: number; bill_date: string; category: ExpenseCategory | null; notes: string | null };
  people: SplitPersonInput[];
};
export type SplitSaveResult = 'saved' | 'error' | 'partial';
type FieldErrors = Partial<Record<'title' | 'total' | 'date' | 'split', string>>;
type Overlay = { phase: OverlayPhase; origin: SwipeOrigin | null } | null;
type Saved = { totalCents: number; owedCents: number };
// Stored for the self row; the app always shows the translated "You" instead.
export const SELF_NAME = 'You';
const cents = (text: string) => { const amount = parseExpenseAmount(text); return amount === null ? null : Math.round(amount * 100); };
const blankPerson = (key: string): Person => ({ key, name: '', amountText: '', isSelf: false, isSettled: false, settledAt: null });

function initialPeople(bill?: SplitBillRecord): Person[] {
  if (!bill) return [{ key: 'self', name: SELF_NAME, amountText: '', isSelf: true, isSettled: true, settledAt: null }, blankPerson('p1')];
  return orderParticipants(bill.split_bill_participants).map((participant) => ({
    key: participant.id, id: participant.id, name: participant.is_self ? SELF_NAME : participant.participant_name,
    amountText: Number(participant.share_amount).toFixed(2), isSelf: participant.is_self, isSettled: participant.is_settled, settledAt: participant.settled_at,
  }));
}

export function SplitBillForm({ initial, onSave, onDone, header, recentNames = [] }: {
  initial?: SplitBillRecord; onSave: (input: SplitBillInput) => Promise<SplitSaveResult>; onDone: () => void; header?: ReactNode; recentNames?: readonly string[];
}) {
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const keyboardVisible = useKeyboardVisible();
  const [title, setTitle] = useState(initial?.title ?? '');
  const [totalText, setTotalText] = useState(initial ? Number(initial.total_amount).toFixed(2) : '');
  const [billDate, setBillDate] = useState(initial?.bill_date ?? localDateISO());
  const [category, setCategory] = useState<ExpenseCategory | null>(initial?.category ?? null);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [notesOpen, setNotesOpen] = useState(!!initial?.notes?.trim());
  const [people, setPeople] = useState<Person[]>(() => initialPeople(initial));
  const [method, setMethod] = useState<SplitMethod>(() => initial ? inferSplitMethod(toCents(initial.total_amount), initialPeople(initial).map((person) => cents(person.amountText) ?? 0)) : 'equal');
  const [showErrors, setShowErrors] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saveResult, setSaveResult] = useState<SplitSaveResult | null>(null);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const nextKey = useRef(people.length + 1);
  const scroll = useRef<ScrollViewInstance>(null);
  // Set from a valid submit until it fails; never cleared after a confirmed save, so a bill is never saved twice.
  const submitting = useRef(false);
  const busy = overlay !== null;

  const totalCents = cents(totalText);
  const equal = totalCents !== null ? equalShares(totalCents, people.length) : null;
  const drafts: ShareDraft[] = people.map((person, index) => ({ name: person.isSelf ? SELF_NAME : person.name, isSelf: person.isSelf, shareCents: method === 'equal' ? equal?.[index] ?? null : cents(person.amountText) }));
  const issues = splitIssues(totalCents, drafts);
  const personError = (index: number) => {
    if (!showErrors) return {};
    const own = issues.filter((issue) => 'index' in issue && issue.index === index);
    return {
      name: own.some((issue) => issue.kind === 'nameRequired') ? t('split.nameRequired') : own.some((issue) => issue.kind === 'duplicateName') ? t('split.duplicateName') : undefined,
      share: method === 'custom' && own.some((issue) => issue.kind === 'shareInvalid') ? t('split.shareInvalid') : undefined,
    };
  };
  const remaining = totalCents !== null ? totalCents - assignedCents(drafts) : null;
  const typedNames = people.filter((person) => !person.isSelf).map((person) => person.name);
  const suggestions = recentNames.filter((name) => !typedNames.some((typed) => typed.trim().toLocaleLowerCase() === name.toLocaleLowerCase())).slice(0, 6);

  function updatePerson(index: number, change: Partial<Person>) {
    setPeople((current) => current.map((person, i) => i === index ? { ...person, ...change } : person));
    setSaveResult(null);
  }

  function addPerson(name = '') {
    setPeople((current) => {
      // A recent name fills the first empty row before adding a new one.
      const empty = name ? current.findIndex((person) => !person.isSelf && !person.name.trim()) : -1;
      if (empty >= 0) return current.map((person, i) => i === empty ? { ...person, name } : person);
      if (current.length >= MAX_PEOPLE) return current;
      return [...current, { ...blankPerson(`p${nextKey.current++}`), name }];
    });
    setSaveResult(null);
  }

  function removePerson(index: number) {
    setPeople((current) => current.length > MIN_PEOPLE && !current[index]?.isSelf ? current.filter((_, i) => i !== index) : current);
    setSaveResult(null);
  }

  function chooseMethod(next: SplitMethod) {
    // Switching to custom starts from the equal shares, so the student only adjusts what differs.
    if (next === 'custom' && method === 'equal' && equal) setPeople((current) => current.map((person, index) => ({ ...person, amountText: (equal[index] / 100).toFixed(2) })));
    setMethod(next);
  }

  function submit(origin: SwipeOrigin | null) {
    if (submitting.current) return;
    const parsedTotal = parseExpenseAmount(totalText);
    const next: FieldErrors = {
      title: title.trim() ? undefined : t('split.titleRequired'),
      total: !totalText.trim() ? t('split.totalRequired') : parsedTotal === null ? t('split.totalInvalid') : undefined,
      date: isValidISODate(billDate) ? undefined : t('split.dateRequired'),
      split: method === 'equal' && totalCents !== null && !equal ? t('split.equalTooSmall')
        : issues.some((issue) => issue.kind === 'totalMismatch') ? t('split.mismatchError') : undefined,
    };
    setErrors(next);
    setShowErrors(true);
    setSaveResult(null);
    if (Object.values(next).some(Boolean) || issues.length || parsedTotal === null) {
      // The slider springs back and the form returns to the top, where most errors are.
      setResetKey((key) => key + 1);
      if (next.title || next.total || next.date) scroll.current?.scrollTo({ y: 0, animated: !reduceMotion });
      AccessibilityInfo.announceForAccessibility(t('split.fixErrors'));
      return;
    }
    const input: SplitBillInput = {
      bill: { title: title.trim(), total_amount: parsedTotal, bill_date: billDate, category, notes: notes.trim() || null },
      people: people.map((person, index) => ({ id: person.id, name: person.isSelf ? SELF_NAME : person.name.trim(), shareCents: drafts[index].shareCents!, isSelf: person.isSelf, isSettled: person.isSelf || person.isSettled, settledAt: person.settledAt })),
    };
    submitting.current = true;
    Keyboard.dismiss();
    setOverlay({ phase: 'saving', origin });
    void (async () => {
      const result = await onSave(input).catch((): SplitSaveResult => 'error');
      if (result === 'saved') {
        setSaved({ totalCents: Math.round(parsedTotal * 100), owedCents: input.people.filter((person) => !person.isSettled).reduce((sum, person) => sum + person.shareCents, 0) });
        setOverlay((current) => current && { ...current, phase: 'success' });
      } else {
        submitting.current = false;
        setSaveResult(result);
        setOverlay((current) => current && { ...current, phase: 'failed' });
      }
    })();
  }

  // After a failed save the overlay has shrunk away: the form is back, unchanged, with the slider reset.
  const restoreForm = useCallback(() => { setOverlay(null); setResetKey((key) => key + 1); }, []);

  const card = [styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }];
  const chip = [styles.chip, { backgroundColor: tokens.cardElevated, borderColor: tokens.border }];
  const summary = totalCents === null ? t('split.summaryNoTotal')
    : method === 'equal' && equal ? t('split.summaryEach', { amount: formatRinggit(Math.max(...equal) / 100), count: people.length })
      : t('split.summaryCustom', { count: people.length });

  return <View style={styles.fill}>
    <ScrollView ref={scroll} style={styles.fill} contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.space4 }]} keyboardShouldPersistTaps="handled">
      <View style={styles.inner}>
        {header}
        {/* 1. The bill: big amount, title, then date / category / note as chips. */}
        <View style={card}>
          <View style={styles.amountRow}>
            <Text style={[styles.currency, financeFontStyle, { color: tokens.cardMutedText }]}>RM</Text>
            <TextInput accessibilityLabel={t('split.total')} value={totalText} onChangeText={(value) => { setTotalText(value); setErrors((current) => ({ ...current, total: undefined, split: undefined })); setSaveResult(null); }}
              placeholder="0.00" placeholderTextColor={tokens.cardMutedText} keyboardType="decimal-pad" selectionColor={tokens.brandCyan} style={[styles.amountInput, financeFontStyle, { color: tokens.cardText }]} />
          </View>
          {errors.total && <Text style={[styles.error, { color: tokens.cardErrorText }]} accessibilityRole="alert">{errors.total}</Text>}
          <TextInput accessibilityLabel={t('split.billTitle')} value={title} onChangeText={(value) => { setTitle(value); setErrors((current) => ({ ...current, title: undefined })); }} maxLength={120}
            placeholder={t('split.billTitlePlaceholder')} placeholderTextColor={tokens.cardMutedText} selectionColor={tokens.brandCyan}
            style={[styles.titleInput, { color: tokens.cardText, borderBottomColor: errors.title ? tokens.cardErrorText : tokens.border }]} />
          {errors.title && <Text style={[styles.error, { color: tokens.cardErrorText }]} accessibilityRole="alert">{errors.title}</Text>}
          <View style={styles.chips}>
            <ExpenseDatePicker variant="chip" value={billDate} onChange={(value) => { setBillDate(value); setErrors((current) => ({ ...current, date: undefined })); }} error={errors.date} label={t('split.date')} pickerTitle={t('split.datePicker')} />
            <Pressable testID="split-category-chip" accessibilityRole="button" accessibilityLabel={`${t('split.category')}: ${category ? t(`expense.category.${category}`) : t('split.categoryNone')}`} onPress={() => setCategoryOpen(true)} style={({ pressed }) => [chip, pressed && styles.pressed]}>
              <Ionicons name={category ? categoryIcons[category] : 'pricetag-outline'} size={16} color={category ? categoryPalette[category] : tokens.brandCyan} />
              <Text style={[styles.chipText, { color: tokens.cardText }]} numberOfLines={1}>{category ? t(`expense.category.${category}`) : t('split.categoryChip')}</Text>
            </Pressable>
            {!notesOpen && <Pressable testID="split-note-chip" accessibilityRole="button" accessibilityLabel={t('split.notes')} onPress={() => setNotesOpen(true)} style={({ pressed }) => [chip, pressed && styles.pressed]}>
              <Ionicons name="add" size={16} color={tokens.brandCyan} /><Text style={[styles.chipText, { color: tokens.cardText }]}>{t('split.addNote')}</Text>
            </Pressable>}
          </View>
          {notesOpen && <ExpenseTextField label={t('split.notes')} value={notes} onChangeText={setNotes} placeholder={t('split.notesPlaceholder')} multiline maxLength={1000} />}
        </View>

        {/* 2. People: one line each, with the split method beside the heading. */}
        <View style={styles.peopleHead}>
          <Text accessibilityRole="header" style={[styles.section, { color: tokens.mutedText }]}>{t('split.people').toLocaleUpperCase()}</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel={t('split.method')} style={[styles.switch, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
            {(['equal', 'custom'] as const).map((id) => {
              const selected = method === id;
              return <Pressable key={id} accessibilityRole="radio" accessibilityLabel={t(id === 'equal' ? 'split.methodEqual' : 'split.methodCustom')} accessibilityState={{ selected, checked: selected }} aria-checked={selected} onPress={() => chooseMethod(id)}
                style={[styles.switchOption, selected && { backgroundColor: tokens.brandBlue }]}>
                <Text style={[styles.switchText, { color: selected ? colors.white : tokens.cardMutedText }]}>{t(id === 'equal' ? 'split.methodEqualShort' : 'split.methodCustomShort')}</Text>
              </Pressable>;
            })}
          </View>
        </View>
        <View style={[card, styles.peopleCard]}>
          {people.map((person, index) => {
            const error = personError(index);
            const displayName = person.isSelf ? t('split.you') : person.name.trim() || t('split.personName', { number: index + 1 });
            const share = drafts[index].shareCents;
            return <View key={person.key} testID={`split-person-${index}`} style={[styles.person, index > 0 && { borderTopWidth: 1, borderTopColor: tokens.border }]}>
              <View style={styles.personRow}>
                <View style={[styles.initial, { backgroundColor: person.isSelf ? tokens.brandBlue : tokens.cardElevated }]}>
                  <Text style={[styles.initialText, { color: person.isSelf ? colors.white : tokens.cardText }]}>{(person.isSelf ? t('split.you') : person.name.trim() || '?').slice(0, 1).toLocaleUpperCase()}</Text>
                </View>
                {person.isSelf ? <View style={styles.nameBox}><Text style={[styles.selfName, { color: tokens.cardText }]}>{t('split.you')}</Text><Text style={[styles.hint, { color: tokens.cardMutedText }]} numberOfLines={1}>{t('split.youPaid')}</Text></View>
                  : <TextInput accessibilityLabel={t('split.personName', { number: index + 1 })} value={person.name} onChangeText={(value) => updatePerson(index, { name: value })} maxLength={80}
                    placeholder={t('split.personPlaceholder')} placeholderTextColor={tokens.cardMutedText} selectionColor={tokens.brandCyan} style={[styles.nameInput, { color: tokens.cardText }]} />}
                {method === 'custom'
                  ? <View style={[styles.shareBox, { backgroundColor: tokens.cardElevated, borderColor: error.share ? tokens.cardErrorText : tokens.border }]}>
                    <Text style={[styles.shareCurrency, financeFontStyle, { color: tokens.cardMutedText }]}>RM</Text>
                    <TextInput accessibilityLabel={t('split.shareFor', { name: displayName })} value={person.amountText} onChangeText={(value) => updatePerson(index, { amountText: value })} placeholder="0.00"
                      placeholderTextColor={tokens.cardMutedText} keyboardType="decimal-pad" selectionColor={tokens.brandCyan} style={[styles.shareInput, financeFontStyle, { color: tokens.cardText }]} />
                  </View>
                  : <Text style={[styles.share, financeFontStyle, { color: share !== null ? tokens.cardText : tokens.cardMutedText }]}>{share !== null ? formatRinggit(share / 100) : '—'}</Text>}
                {!person.isSelf && <Pressable accessibilityRole="button" accessibilityLabel={t('split.removePerson', { name: displayName })} accessibilityState={{ disabled: people.length <= MIN_PEOPLE }} disabled={people.length <= MIN_PEOPLE} hitSlop={4}
                  onPress={() => removePerson(index)} style={[styles.remove, people.length <= MIN_PEOPLE && styles.dimmed]}><Ionicons name="close" size={20} color={tokens.cardMutedText} /></Pressable>}
              </View>
              {(error.name || error.share) && <Text style={[styles.error, styles.personError, { color: tokens.cardErrorText }]} accessibilityRole="alert">{error.name ?? error.share}</Text>}
            </View>;
          })}
          <Pressable accessibilityRole="button" accessibilityLabel={t('split.morePeople')} accessibilityState={{ disabled: people.length >= MAX_PEOPLE }} disabled={people.length >= MAX_PEOPLE} onPress={() => addPerson()}
            style={({ pressed }) => [styles.addRow, { borderTopColor: tokens.border }, (pressed || people.length >= MAX_PEOPLE) && styles.pressed]}>
            <View style={[styles.initial, styles.addIcon, { borderColor: tokens.pageAccent }]}><Ionicons name="add" size={18} color={tokens.pageAccent} /></View>
            <Text style={[styles.addText, { color: tokens.pageAccent }]}>{t('split.morePeople')}</Text>
          </Pressable>
          {suggestions.length > 0 && people.length < MAX_PEOPLE && <View testID="split-recent" style={styles.recent}>
            <Text style={[styles.hint, { color: tokens.cardMutedText }]}>{t('split.recent')}</Text>
            <View style={styles.chips}>{suggestions.map((name) => <Pressable key={name} accessibilityRole="button" accessibilityLabel={t('split.addRecent', { name })} onPress={() => addPerson(name)} style={({ pressed }) => [chip, pressed && styles.pressed]}>
              <Ionicons name="add" size={14} color={tokens.brandCyan} /><Text style={[styles.chipText, { color: tokens.cardText }]} numberOfLines={1}>{name}</Text>
            </Pressable>)}</View>
          </View>}
          {method === 'custom' && remaining !== null && <View testID="split-remaining" style={[styles.remaining, { backgroundColor: tokens.cardElevated }]} accessibilityLiveRegion="polite">
            <Ionicons name={remaining === 0 ? 'checkmark-circle-outline' : 'alert-circle-outline'} size={18} color={remaining === 0 ? tokens.successText : remaining < 0 ? tokens.cardErrorText : tokens.brandCyan} />
            <Text style={[styles.remainingText, { color: tokens.cardText }]}>{remaining === 0 ? t('split.allAssigned', { amount: formatRinggit(totalCents! / 100) }) : remaining > 0 ? t('split.remaining', { amount: formatRinggit(remaining / 100) }) : t('split.over', { amount: formatRinggit(-remaining / 100) })}</Text>
          </View>}
          {method === 'equal' && equal && totalCents !== null && <Text testID="split-remaining" style={[styles.hint, { color: tokens.cardMutedText }]}>{t('split.allAssigned', { amount: formatRinggit(totalCents / 100) })}</Text>}
        </View>
        <View style={styles.note}><Ionicons name="information-circle-outline" size={17} color={tokens.mutedText} /><Text style={[styles.hint, styles.noteText, { color: tokens.mutedText }]}>{t('split.noAccount')}</Text></View>
        {errors.split && <Text style={[styles.error, { color: tokens.errorText }]} accessibilityRole="alert">{errors.split}</Text>}
        {saveResult && <Text style={[styles.error, { color: tokens.errorText }]} accessibilityRole="alert">{t(saveResult === 'partial' ? 'split.partialSaveError' : 'split.saveError')}</Text>}
      </View>
    </ScrollView>

    {/* 3. The save footer on the page background (as Manage budget): a quiet summary line, slide to save, and the tap-to-save link. Like Add subscription,
        it stays behind the keyboard (hidden while it is open) instead of riding up over the fields. */}
    <View testID="split-save-footer" style={[styles.footer, { backgroundColor: tokens.screenBackground, paddingBottom: Math.max(insets.bottom, spacing.space3) + spacing.space2 }, keyboardVisible && !busy && styles.hidden]}>
      <View style={[styles.inner, styles.footerInner]}>
        <Text testID="split-summary-line" style={[styles.summary, { color: tokens.mutedText }]} numberOfLines={1} accessibilityLiveRegion="polite">{summary}</Text>
        <SwipeToSave testID="split-swipe" label={t('split.slideToSave')} disabled={busy} resetKey={resetKey} onComplete={submit} />
        <Pressable accessibilityRole="button" accessibilityLabel={initial ? t('split.saveChanges') : t('split.save')} accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => submit(null)} style={styles.tapSave}>
          <Text style={[styles.tapSaveText, { color: tokens.pageAccent }]}>{t('split.tapToSave')}</Text>
        </Pressable>
      </View>
    </View>

    {overlay && <SaveSuccessOverlay testIDPrefix="split" phase={overlay.phase === 'success' && !saved ? 'saving' : overlay.phase} origin={overlay.origin} reduceMotion={reduceMotion}
      savingLabel={t('split.saving')} title={initial ? t('split.updatedTitle') : t('split.savedTitle')} amount={saved ? formatRinggit(saved.totalCents / 100) : ''} continueLabel={t('split.tapToContinue')}
      announcement={saved ? t('split.savedA11y', { title: initial ? t('split.updatedTitle') : t('split.savedTitle'), amount: formatRinggit(saved.totalCents / 100), owed: formatRinggit(saved.owedCents / 100) }) : t('split.savedTitle')}
      onHidden={restoreForm} onContinue={onDone}
      details={(ink) => saved && <>
        <Text style={[styles.successLine, { color: ink }]} numberOfLines={1}>{title.trim()}</Text>
        <Text style={[styles.successLine, { color: ink }]}>{saved.owedCents > 0 ? t('split.savedOwed', { amount: formatRinggit(saved.owedCents / 100) }) : t('split.savedAllPaid')}</Text>
      </>} />}

    <Modal visible={categoryOpen} transparent animationType="slide" onRequestClose={() => setCategoryOpen(false)}>
      <View style={styles.sheetRoot}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: tokens.modalScrim }]} accessibilityLabel={t('split.cancel')} onPress={() => setCategoryOpen(false)} />
        <View testID="split-category-sheet" accessibilityViewIsModal aria-modal style={[styles.sheet, { backgroundColor: tokens.cardBackground, borderColor: tokens.border, paddingBottom: insets.bottom + spacing.space5 }]}>
          <View style={[styles.handle, { backgroundColor: tokens.border }]} />
          <Text accessibilityRole="header" style={[styles.sheetTitle, { color: tokens.cardText }]}>{t('split.chooseCategory')}</Text>
          {([null, ...EXPENSE_CATEGORIES] as const).map((id) => {
            const selected = category === id;
            return <Pressable key={id ?? 'none'} accessibilityRole="radio" accessibilityState={{ selected, checked: selected }} aria-checked={selected} onPress={() => { setCategory(id); setCategoryOpen(false); }}
              style={({ pressed }) => [styles.option, selected && { backgroundColor: tokens.cardElevated }, pressed && styles.pressed]}>
              <Ionicons name={id ? categoryIcons[id] : 'remove-circle-outline'} size={20} color={id ? categoryPalette[id] : tokens.brandCyan} />
              <Text style={[styles.optionText, { color: tokens.cardText }]}>{id ? t(`expense.category.${id}`) : t('split.categoryNone')}</Text>
              {selected && <Ionicons name="checkmark" size={20} color={tokens.pageAccent} />}
            </Pressable>;
          })}
        </View>
      </View>
    </Modal>
  </View>;
}

// Inputs carry minWidth 0 so they shrink inside rows (a web text field otherwise keeps its default width).
const styles = StyleSheet.create({
  fill: { flex: 1 }, content: { flexGrow: 1, paddingHorizontal: spacing.space6, paddingBottom: spacing.space6 }, inner: { width: '100%', maxWidth: 520, alignSelf: 'center' },
  card: { borderWidth: 1, borderRadius: radius.radiusLg, padding: spacing.space5, gap: spacing.space3 },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2 },
  currency: { fontSize: 22 }, amountInput: { flex: 1, minWidth: 0, fontSize: 38, minHeight: 56, paddingVertical: 0 },
  titleInput: { ...typography.body, minWidth: 0, fontSize: 18, fontWeight: '600', minHeight: 48, borderBottomWidth: 1, paddingVertical: spacing.space2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.space2 },
  chip: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: spacing.space1, borderWidth: 1, borderRadius: radius.radiusFull, paddingHorizontal: spacing.space3, maxWidth: '100%' },
  chipText: { ...typography.label, fontWeight: '600', flexShrink: 1 }, pressed: { opacity: 0.6 }, dimmed: { opacity: 0.35 },
  peopleHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.space3, marginTop: spacing.space6, marginBottom: spacing.space3 },
  section: { ...typography.label, fontWeight: '700', letterSpacing: 1 },
  switch: { flexDirection: 'row', borderWidth: 1, borderRadius: radius.radiusFull, padding: 3 },
  switchOption: { minHeight: 36, minWidth: 80, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.space3 },
  switchText: { ...typography.label, fontWeight: '700' },
  peopleCard: { paddingVertical: spacing.space2, paddingHorizontal: spacing.space4, gap: 0 },
  person: { paddingVertical: spacing.space2 },
  personRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing.space2 },
  initial: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }, initialText: { ...typography.body, fontWeight: '700' },
  nameBox: { flex: 1, gap: 2 }, selfName: { ...typography.body, fontWeight: '700' },
  nameInput: { ...typography.body, flex: 1, minWidth: 0, minHeight: 44, paddingVertical: 0 },
  share: { fontSize: 16, minWidth: 84, flexShrink: 0, textAlign: 'right' },
  shareBox: { width: 104, flexShrink: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: radius.radiusMd, paddingHorizontal: spacing.space2, gap: spacing.space1 },
  shareCurrency: { fontSize: 13 }, shareInput: { flex: 1, minWidth: 0, fontSize: 16, minHeight: 42, paddingVertical: 0, textAlign: 'right' },
  remove: { width: 32, height: 44, alignItems: 'center', justifyContent: 'center' },
  personError: { marginLeft: 44 },
  addRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing.space3, borderTopWidth: 1, paddingVertical: spacing.space2 },
  addIcon: { borderWidth: 1.5, borderStyle: 'dashed' }, addText: { ...typography.body, fontWeight: '600' },
  recent: { gap: spacing.space2, paddingBottom: spacing.space3 },
  remaining: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2, borderRadius: radius.radiusMd, padding: spacing.space3, marginBottom: spacing.space3 }, remainingText: { ...typography.body, flex: 1 },
  hint: { ...typography.label, lineHeight: 19 },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.space2, marginTop: spacing.space4 }, noteText: { flex: 1 },
  error: { ...typography.label, lineHeight: 20, marginTop: spacing.space2 },
  footer: { paddingTop: spacing.space3, paddingHorizontal: spacing.space6 },
  footerInner: { gap: spacing.space1 },
  summary: { ...typography.label, fontWeight: '600', textAlign: 'center' },
  tapSave: { minHeight: 44, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', paddingHorizontal: spacing.space4 },
  tapSaveText: { ...typography.label, fontSize: 14 }, hidden: { display: 'none' },
  successLine: { ...typography.body, textAlign: 'center' },
  sheetRoot: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: radius.radiusLg, borderTopRightRadius: radius.radiusLg, borderWidth: 1, padding: spacing.space5, gap: spacing.space1 },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: spacing.space3 },
  sheetTitle: { ...typography.sectionTitle, marginBottom: spacing.space2 },
  option: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing.space3, borderRadius: radius.radiusMd, paddingHorizontal: spacing.space3 },
  optionText: { ...typography.body, flex: 1 },
});
