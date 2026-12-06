import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation } from 'expo-router';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text, TextInput } from '@/components/AppText';
import { financeFontStyle } from '@/components/FinanceNumber';
import { SaveSuccessOverlay } from '@/components/finance/SaveSuccessOverlay';
import type { OverlayPhase } from '@/components/finance/SaveSuccessOverlay';
import { SwipeToSave } from '@/components/finance/SwipeToSave';
import type { SwipeOrigin } from '@/components/finance/SwipeToSave';
import { CategorySuggestion } from '@/components/wallet/CategorySuggestion';
import { ExpenseDatePicker } from '@/components/wallet/ExpenseDatePicker';
import { categoryIcons } from '@/components/wallet/ExpenseHistoryRow';
import { ExpenseTextField } from '@/components/wallet/ExpenseTextField';
import type { TranslationKey } from '@/constants/i18n';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { useExpenseDraft } from '@/hooks/useExpenseDraft';
import type { ExpenseDraftInitial } from '@/hooks/useExpenseDraft';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { EXPENSE_CATEGORIES } from '@/lib/expenseForm';
import type { ExpenseInput } from '@/lib/expenseForm';
import { formatRinggit } from '@/lib/expenseHistory';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

export type ExpenseFormInitial = ExpenseDraftInitial;
type Overlay = { phase: OverlayPhase; origin: SwipeOrigin | null } | null;

/**
 * The Add and Edit expense screen body (refined 2026-12-06, owner request: match the subscription and split bill
 * forms). A big RM amount and the title on top, date and note as chips, the category as five one-tap tiles (the
 * optional suggestion sits above them and still only fills the field when used), and the app's slide to save on the
 * page background with "Or tap to save". Validation, the suggestion, and the data written are unchanged
 * (`useExpenseDraft`, shared with the receipt Review step). The shared blue overlay shows saving, then success only
 * after `onSave` confirms; a failure shrinks it away and keeps every value. `onDone` leaves the screen.
 */
export function ExpenseForm({ heading, initial, onBack, onSave, onDone, submitKey, savingKey, errorKey, successKey, suggestCategory = false }: {
  heading: string;
  initial?: ExpenseFormInitial;
  onBack: () => void;
  /** Offer an optional category suggestion from the student's own past expenses (never applied automatically). */
  suggestCategory?: boolean;
  onSave: (input: ExpenseInput) => Promise<boolean>;
  onDone: () => void;
  /** The tap-to-save button's accessible name ("Save expense" / "Save changes"). */
  submitKey: TranslationKey;
  savingKey: TranslationKey;
  errorKey: TranslationKey;
  successKey: TranslationKey;
}) {
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const keyboardVisible = useKeyboardVisible();
  const navigation = useNavigation();
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [saved, setSaved] = useState<ExpenseInput | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [notesOpen, setNotesOpen] = useState(!!initial?.notes.trim());
  const scroll = useRef<ScrollViewInstance>(null);
  const origin = useRef<SwipeOrigin | null>(null);
  // Set once a save is confirmed, so the form can never save twice.
  const done = useRef(false);
  const busy = overlay !== null;

  // As on Add subscription: the iOS 26 full-screen back swipe would take the slide-to-save drag. The edge swipe stays.
  useLayoutEffect(() => { navigation.setOptions({ fullScreenGestureEnabled: false }); }, [navigation]);

  // `useExpenseDraft` calls this only after its validation passes, so the overlay opens only for a valid form.
  const draft = useExpenseDraft({
    initial, errorKey, suggestCategory,
    onSave: async (input) => {
      Keyboard.dismiss();
      setOverlay({ phase: 'saving', origin: origin.current });
      const ok = await onSave(input).catch(() => false);
      if (ok) { done.current = true; setSaved(input); setOverlay((current) => current && { ...current, phase: 'success' }); }
      else setOverlay((current) => current && { ...current, phase: 'failed' });
      return ok;
    },
  });
  const { errors } = draft;

  function submit(from: SwipeOrigin | null) {
    if (done.current || draft.saving) return;
    origin.current = from;
    void draft.save().then((firstInvalid) => {
      if (!firstInvalid) return;
      // Invalid: the slider springs back and the form returns to the field to fix.
      setResetKey((key) => key + 1);
      if (firstInvalid !== 'category') scroll.current?.scrollTo({ y: 0, animated: !reduceMotion });
      AccessibilityInfo.announceForAccessibility(t('expense.fixErrors'));
    });
  }

  // After a failed save the overlay has shrunk away: the form is back, unchanged, with the slider reset.
  const restoreForm = useCallback(() => { setOverlay(null); setResetKey((key) => key + 1); }, []);

  const card = [styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }];
  const chip = [styles.chip, { backgroundColor: tokens.cardElevated, borderColor: tokens.border }];
  const successTitle = t(successKey);

  return <KeyboardAvoidingView style={[styles.fill, { backgroundColor: tokens.screenBackground }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView ref={scroll} style={styles.fill} contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.space2 }]} keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}>
      <View style={styles.header}>
        <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={t('common.back')} style={styles.back}><Ionicons name="arrow-back" size={22} color={tokens.screenText} /></Pressable>
        <Text accessibilityRole="header" style={[styles.title, { color: tokens.screenText }]} numberOfLines={1}>{heading}</Text>
      </View>

      {/* 1. The expense: big amount, title, then date and note as chips. */}
      <View style={card}>
        <View style={styles.amountRow}>
          <Text style={[styles.currency, financeFontStyle, { color: tokens.cardMutedText }]}>RM</Text>
          <TextInput accessibilityLabel={t('expense.amount')} value={draft.amountText} onChangeText={draft.setAmountText} placeholder="0.00" placeholderTextColor={tokens.cardMutedText}
            keyboardType="decimal-pad" selectionColor={tokens.brandCyan} style={[styles.amountInput, financeFontStyle, { color: tokens.cardText }]} />
        </View>
        {errors.amount && <Text style={[styles.error, { color: tokens.cardErrorText }]} accessibilityRole="alert">{errors.amount}</Text>}
        <TextInput accessibilityLabel={t('expense.title')} value={draft.title} onChangeText={draft.setTitle} maxLength={120} placeholder={t('expense.titlePlaceholder')}
          placeholderTextColor={tokens.cardMutedText} selectionColor={tokens.brandCyan} style={[styles.titleInput, { color: tokens.cardText, borderBottomColor: errors.title ? tokens.cardErrorText : tokens.border }]} />
        {errors.title && <Text style={[styles.error, { color: tokens.cardErrorText }]} accessibilityRole="alert">{errors.title}</Text>}
        <View style={styles.chips}>
          <ExpenseDatePicker variant="chip" value={draft.expenseDate} onChange={draft.setExpenseDate} error={errors.date} />
          {!notesOpen && <Pressable testID="expense-note-chip" accessibilityRole="button" accessibilityLabel={t('expense.addNote')} onPress={() => setNotesOpen(true)} style={({ pressed }) => [chip, pressed && styles.pressed]}>
            <Ionicons name="add" size={16} color={tokens.brandCyan} /><Text style={[styles.chipText, { color: tokens.cardText }]}>{t('expense.addNote')}</Text>
          </Pressable>}
        </View>
        {notesOpen && <ExpenseTextField label={t('expense.notes')} value={draft.notes} onChangeText={draft.setNotes} placeholder={t('expense.notesPlaceholder')} multiline maxLength={1000} />}
      </View>

      {/* 2. Category: one tap on a tile. The optional suggestion appears above while nothing is chosen. */}
      <View style={card}>
        <Text style={[styles.label, { color: tokens.cardMutedText }]}>{t('expense.category')}</Text>
        {draft.suggestion.visible && <CategorySuggestion state={draft.suggestion.state} onUse={draft.suggestion.use} onDismiss={draft.suggestion.dismiss} />}
        <View role="radiogroup" accessibilityLabel={t('expense.category')} style={styles.tiles}>
          {EXPENSE_CATEGORIES.map((id) => {
            const selected = draft.category === id;
            return <Pressable key={id} accessibilityRole="radio" accessibilityLabel={t(`expense.category.${id}`)} aria-checked={selected} onPress={() => draft.setCategory(id)}
              style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
              <View style={[styles.tileIcon, { backgroundColor: selected ? tokens.brandBlue : tokens.cardElevated, borderColor: selected ? tokens.brandBlue : errors.category ? tokens.cardErrorText : tokens.border }]}>
                <Ionicons name={selected ? 'checkmark' : categoryIcons[id]} size={22} color={selected ? colors.white : tokens.brandCyan} />
              </View>
              <Text style={[styles.tileText, { color: selected ? tokens.pageAccent : tokens.cardText }]} numberOfLines={1}>{t(`expense.categoryShort.${id}`)}</Text>
            </Pressable>;
          })}
        </View>
        {errors.category && <Text style={[styles.error, { color: tokens.cardErrorText }]} accessibilityRole="alert">{errors.category}</Text>}
      </View>
    </ScrollView>

    {/* The save footer on the page background, as Manage budget; hidden while the keyboard is open. */}
    <View testID="expense-save-footer" style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.space3) + spacing.space2, backgroundColor: tokens.screenBackground }, keyboardVisible && !busy && styles.hidden]}>
      <View style={styles.footerInner}>
        {draft.saveError && !busy && <Text testID="expense-save-error" style={[styles.saveError, { color: tokens.errorText }]} accessibilityRole="alert">{draft.saveError}</Text>}
        <SwipeToSave testID="expense-swipe" label={t('expense.slideToSave')} disabled={busy} resetKey={resetKey} onComplete={submit} />
        <Pressable accessibilityRole="button" accessibilityLabel={t(submitKey)} accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => submit(null)} style={styles.tapSave}>
          <Text style={[styles.tapSaveText, { color: tokens.pageAccent }]}>{t('expense.tapToSave')}</Text>
        </Pressable>
      </View>
    </View>

    {overlay && <SaveSuccessOverlay testIDPrefix="expense" phase={overlay.phase === 'success' && !saved ? 'saving' : overlay.phase} origin={overlay.origin} reduceMotion={reduceMotion}
      savingLabel={t(savingKey)} title={successTitle} amount={saved ? formatRinggit(saved.amount) : ''} continueLabel={t('expense.tapToContinue')}
      announcement={saved ? t('expense.savedA11y', { title: successTitle, amount: formatRinggit(saved.amount), name: saved.title, category: t(`expense.category.${saved.category}`) }) : successTitle}
      onHidden={restoreForm} onContinue={onDone}
      details={(ink) => saved && <View style={styles.successRow}>
        <Ionicons name={categoryIcons[saved.category]} size={18} color={ink} />
        <Text style={[styles.successText, { color: ink }]} numberOfLines={1}>{saved.title} · {t(`expense.category.${saved.category}`)}</Text>
      </View>} />}
  </KeyboardAvoidingView>;
}

// Inputs carry minWidth 0 so they shrink inside rows (a web text field otherwise keeps its default width).
const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: spacing.space6, paddingBottom: spacing.space6, gap: spacing.space3, width: '100%', maxWidth: 568, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.space1, marginLeft: -spacing.space2, marginBottom: spacing.space2 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { ...typography.screenTitle, flex: 1 },
  card: { borderWidth: 1, borderRadius: radius.radiusLg, padding: spacing.space4, gap: spacing.space3 },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2 },
  currency: { fontSize: 22 }, amountInput: { flex: 1, minWidth: 0, fontSize: 38, minHeight: 56, paddingVertical: 0 },
  titleInput: { ...typography.body, minWidth: 0, fontSize: 18, fontWeight: '600', minHeight: 48, borderBottomWidth: 1, paddingVertical: spacing.space2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.space2 },
  chip: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: spacing.space1, borderWidth: 1, borderRadius: radius.radiusFull, paddingHorizontal: spacing.space3 },
  chipText: { ...typography.label, fontWeight: '600' },
  label: { ...typography.label, fontWeight: '600' },
  tiles: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.space1 },
  tile: { flex: 1, minWidth: 0, alignItems: 'center', gap: spacing.space1, paddingVertical: spacing.space1 },
  tileIcon: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  tileText: { ...typography.label, fontSize: 12, fontWeight: '600', textAlign: 'center' },
  pressed: { opacity: 0.6 },
  error: { ...typography.label },
  hidden: { display: 'none' },
  footer: { paddingHorizontal: spacing.space6, paddingTop: spacing.space3 },
  footerInner: { gap: spacing.space1, width: '100%', maxWidth: 520, alignSelf: 'center' },
  saveError: { ...typography.label, lineHeight: 19, textAlign: 'center' },
  tapSave: { minHeight: 44, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', paddingHorizontal: spacing.space4 },
  tapSaveText: { ...typography.label, fontSize: 14 },
  successRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2, maxWidth: '100%' },
  successText: { ...typography.body, flexShrink: 1 },
});
