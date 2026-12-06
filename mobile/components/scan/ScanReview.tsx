import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation } from 'expo-router';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/AppText';
import { financeFontStyle } from '@/components/FinanceNumber';
import type { ScrollViewInstance, TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SaveSuccessOverlay } from '@/components/finance/SaveSuccessOverlay';
import type { OverlayPhase } from '@/components/finance/SaveSuccessOverlay';
import { SwipeToSave } from '@/components/finance/SwipeToSave';
import type { SwipeOrigin } from '@/components/finance/SwipeToSave';
import { DetectedTextSheet } from '@/components/scan/DetectedTextSheet';
import { ReceiptItemsCard } from '@/components/scan/ReceiptItemsCard';
import { ReceiptPhotoRow } from '@/components/scan/ReceiptPhotoRow';
import { ReviewFlag } from '@/components/scan/ReviewFlag';
import { CategorySuggestion } from '@/components/wallet/CategorySuggestion';
import { CategoryTiles } from '@/components/wallet/CategoryTiles';
import { categoryIcons } from '@/components/wallet/ExpenseHistoryRow';
import { ExpenseDatePicker } from '@/components/wallet/ExpenseDatePicker';
import { ExpenseTextField } from '@/components/wallet/ExpenseTextField';
import { radius, spacing, typography } from '@/constants/theme';
import { useExpenseDraft } from '@/hooks/useExpenseDraft';
import type { ExpenseDraftField } from '@/hooks/useExpenseDraft';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { parseExpenseAmount } from '@/lib/expenseForm';
import type { ExpenseInput } from '@/lib/expenseForm';
import { formatRinggit } from '@/lib/expenseHistory';
import type { ReceiptOcrResult } from '@/lib/receiptOcr';
import { draftAmount, draftItems, reviewFlags, suggestRetake } from '@/lib/scanFlow';
import type { DraftItem, ReviewField } from '@/lib/scanFlow';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

/**
 * Step 3: a compact review. Photo row → Details (merchant, date, total, category, optional note) with the server's
 * uncertain fields marked "Check" → Items (only when the server returned them) → "View detected text" (a sheet).
 * Saving is the app's slide to save (or "Or tap to save", named "Save expense"), fixed at the bottom outside the scroll
 * area on the page background and hidden only while the keyboard is open (2026-12-06); the shared blue overlay then shows
 * saving, and success only after `onSave` confirms; `onDone` leaves the screen. Category (one-tap tiles) always starts
 * empty; the optional suggestion is applied only when tapped. Nothing is saved until the student saves.
 * When the photo was hard to read (no text, or two or more uncertain fields), the notice offers "Retake photo" until
 * the student edits a field, so retaking never discards their changes.
 */
export function ScanReview({ imageUri, result, onSave, onDone, onBack, onRetake }: {
  imageUri: string; result: ReceiptOcrResult; onSave: (input: ExpenseInput) => Promise<boolean>; onDone: () => void; onBack: () => void; onRetake: () => void;
}) {
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const keyboardVisible = useKeyboardVisible();
  const reduceMotion = useReducedMotion();
  const navigation = useNavigation();
  const [overlay, setOverlay] = useState<{ phase: OverlayPhase; origin: SwipeOrigin | null } | null>(null);
  const [saved, setSaved] = useState<ExpenseInput | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const origin = useRef<SwipeOrigin | null>(null);
  // Set once a save is confirmed, so the receipt can never be saved twice.
  const done = useRef(false);
  const busy = overlay !== null;
  // As on Add expense: the iOS 26 full-screen back swipe would take the slide-to-save drag. The edge swipe stays.
  useLayoutEffect(() => { navigation.setOptions({ fullScreenGestureEnabled: false }); }, [navigation]);
  // `useExpenseDraft` calls this only after its validation passes, so the overlay opens only for a valid review.
  const draft = useExpenseDraft({
    initial: { title: result.merchantName ?? '', amount: draftAmount(result.totalAmount), category: null, expenseDate: result.purchaseDate ?? '', notes: '' },
    errorKey: 'scan.saveError', suggestCategory: true,
    onSave: async (input) => {
      Keyboard.dismiss();
      setOverlay({ phase: 'saving', origin: origin.current });
      const ok = await onSave(input).catch(() => false);
      if (ok) { done.current = true; setSaved(input); setOverlay((current) => current && { ...current, phase: 'success' }); }
      else setOverlay((current) => current && { ...current, phase: 'failed' });
      return ok;
    },
  });
  const restoreForm = useCallback(() => { setOverlay(null); setResetKey((key) => key + 1); }, []);
  const [flags] = useState(() => reviewFlags(result.warnings));
  const [edited, setEdited] = useState<Record<ReviewField, boolean>>({ merchant: false, date: false, total: false });
  const [items, setItems] = useState<DraftItem[]>(() => draftItems(result.items));
  const [noteOpen, setNoteOpen] = useState(false);
  const [textOpen, setTextOpen] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const merchantInput = useRef<TextInputInstance>(null);
  const amountInput = useRef<TextInputInstance>(null);
  const layout = useRef<{ card: number; fields: Partial<Record<ExpenseDraftField, number>> }>({ card: 0, fields: {} });
  const { errors } = draft;
  const flagged = (field: ReviewField) => flags.fields[field] && !edited[field];
  const retake = suggestRetake(flags) && !Object.values(edited).some(Boolean);
  const markEdited = (field: ReviewField) => setEdited((current) => current[field] ? current : { ...current, [field]: true });
  const a11y = (label: string, field: ReviewField) => flagged(field) ? `${label}, ${t('scan.needsReview')}` : label;
  const divider = <View style={[styles.divider, { backgroundColor: tokens.border }]} />;

  async function save(from: SwipeOrigin | null) {
    if (done.current || draft.saving) return;
    origin.current = from;
    const invalid = await draft.save();
    if (!invalid) return;
    setResetKey((key) => key + 1);
    AccessibilityInfo.announceForAccessibility(t('expense.fixErrors'));
    // Bring the first invalid field into view, and focus it when it is a text field.
    scroll.current?.scrollTo({ y: Math.max(0, layout.current.card + (layout.current.fields[invalid] ?? 0) - spacing.space4), animated: true });
    if (invalid === 'title') merchantInput.current?.focus();
    if (invalid === 'amount') amountInput.current?.focus();
  }

  const label = (text: string, field: ReviewField) => <View style={styles.labelRow}>
    <Text style={[styles.fieldLabel, { color: tokens.cardText }]}>{text}</Text>
    {flagged(field) && <ReviewFlag testID={`scan-flag-${field}`} />}
  </View>;

  return <KeyboardAvoidingView testID="scan-review" style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView ref={scroll} style={styles.fill} contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.space2 }]} keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}>
      <View style={styles.header}>
        <Pressable testID="scan-review-back" onPress={onBack} accessibilityRole="button" accessibilityLabel={t('common.back')} style={styles.back}><Ionicons name="arrow-back" size={22} color={tokens.screenText} /></Pressable>
        <Text accessibilityRole="header" style={[styles.title, { color: tokens.screenText }]} numberOfLines={1}>{t('scan.reviewTitle')}</Text>
      </View>

      <ReceiptPhotoRow uri={imageUri} />

      <View testID="scan-details" onLayout={(event) => { layout.current.card = event.nativeEvent.layout.y; }} style={[styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
        <Text accessibilityRole="header" style={[styles.heading, { color: tokens.cardMutedText }]}>{t('scan.details')}</Text>
        {(retake || flags.noText || flags.other) && <View testID="scan-review-notice" style={styles.noticeBlock}>
          <View style={styles.notice}>
            <Ionicons name="alert-circle-outline" size={18} color={tokens.cardWarningText} />
            <Text accessibilityLiveRegion="polite" style={[styles.noticeText, { color: tokens.cardWarningText }]}>
              {t(flags.noText ? 'scan.warningNoText' : retake ? 'scan.retakeHint' : 'scan.warningOther')}
            </Text>
          </View>
          {retake && <Pressable testID="scan-retake" onPress={onRetake} accessibilityRole="button"
            style={({ pressed }) => [styles.retake, { borderColor: tokens.border, backgroundColor: tokens.cardElevated }, pressed && styles.pressed]}>
            <Ionicons name="camera-outline" size={18} color={tokens.cardText} />
            <Text style={[styles.retakeText, { color: tokens.cardText }]}>{t('scan.retake')}</Text>
          </Pressable>}
        </View>}

        <View onLayout={(event) => { layout.current.fields.title = event.nativeEvent.layout.y; }} style={styles.field}>
          {label(t('scan.merchant'), 'merchant')}
          <TextInput ref={merchantInput} testID="scan-merchant" value={draft.title} multiline submitBehavior="blurAndSubmit" returnKeyType="done" maxLength={120}
            onChangeText={(value) => { draft.setTitle(value.replace(/\s*\n\s*/g, ' ')); markEdited('merchant'); }}
            placeholder={flagged('merchant') && !draft.title ? t('scan.notFound') : t('scan.merchantPlaceholder')} placeholderTextColor={tokens.cardMutedText}
            selectionColor={tokens.brandCyan} accessibilityLabel={a11y(t('scan.merchant'), 'merchant')}
            style={[styles.input, styles.merchant, { color: tokens.cardText, backgroundColor: tokens.cardElevated, borderColor: errors.title ? tokens.cardErrorText : tokens.border }]} />
          {errors.title && <Text style={[styles.error, { color: tokens.cardErrorText }]} accessibilityRole="alert">{errors.title}</Text>}
        </View>
        {divider}
        <View onLayout={(event) => { layout.current.fields.date = event.nativeEvent.layout.y; }}>
          <ExpenseDatePicker variant="row" label={t('scan.date')} value={draft.expenseDate} error={errors.date}
            onChange={(value) => { draft.setExpenseDate(value); markEdited('date'); }}
            placeholder={flagged('date') ? t('scan.dateNotFound') : undefined}
            accessory={flagged('date') ? <ReviewFlag testID="scan-flag-date" /> : undefined} a11ySuffix={flagged('date') ? t('scan.needsReview') : undefined} />
        </View>
        {divider}
        <View onLayout={(event) => { layout.current.fields.amount = event.nativeEvent.layout.y; }} style={styles.field}>
          {label(t('scan.total'), 'total')}
          <Pressable accessible={false} onPress={() => amountInput.current?.focus()} style={[styles.amountControl, { backgroundColor: tokens.cardElevated, borderColor: errors.amount ? tokens.cardErrorText : tokens.border }]}>
            <Text style={[styles.prefix, financeFontStyle, { color: tokens.cardMutedText }]}>RM</Text>
            <TextInput ref={amountInput} testID="scan-total" value={draft.amountText} keyboardType="decimal-pad"
              onChangeText={(value) => { draft.setAmountText(value); markEdited('total'); }}
              placeholder={flagged('total') && !draft.amountText ? t('scan.notFound') : '0.00'} placeholderTextColor={tokens.cardMutedText}
              selectionColor={tokens.brandCyan} accessibilityLabel={a11y(t('scan.total'), 'total')} style={[styles.amountInput, financeFontStyle, { color: tokens.cardText }]} />
          </Pressable>
          {errors.amount && <Text style={[styles.error, { color: tokens.cardErrorText }]} accessibilityRole="alert">{errors.amount}</Text>}
        </View>
        {divider}
        <View onLayout={(event) => { layout.current.fields.category = event.nativeEvent.layout.y; }} style={styles.field}>
          {draft.suggestion.visible && <CategorySuggestion state={draft.suggestion.state} onUse={draft.suggestion.use} onDismiss={draft.suggestion.dismiss} />}
          <Text style={[styles.fieldLabel, { color: tokens.cardText }]}>{t('expense.category')}</Text>
          <CategoryTiles testID="scan-category" value={draft.category} onSelect={draft.setCategory} error={!!errors.category} />
          {errors.category && <Text style={[styles.error, { color: tokens.cardErrorText }]} accessibilityRole="alert">{errors.category}</Text>}
        </View>
        {divider}
        {noteOpen ? <ExpenseTextField label={t('expense.notes')} value={draft.notes} onChangeText={draft.setNotes} placeholder={t('expense.notesPlaceholder')} multiline maxLength={1000} />
          : <Pressable testID="scan-add-note" accessibilityRole="button" onPress={() => setNoteOpen(true)} style={styles.noteRow}>
            <Ionicons name="add" size={18} color={tokens.pageAccent} /><Text style={[styles.link, { color: tokens.pageAccent }]}>{t('scan.addNote')}</Text>
          </Pressable>}
      </View>

      {result.items.length > 0 && <ReceiptItemsCard items={items} totalAmount={parseExpenseAmount(draft.amountText)} incomplete={flags.itemsIncomplete} onChange={setItems} />}

      <Pressable testID="scan-view-text" accessibilityRole="button" onPress={() => setTextOpen(true)} style={styles.textLink}>
        <Ionicons name="document-text-outline" size={17} color={tokens.pageAccent} />
        <Text style={[styles.link, { color: tokens.pageAccent }]}>{t('scan.viewText')}</Text>
      </Pressable>
    </ScrollView>

    {/* Fixed outside the scroll area so it stays visible; hidden while typing so it never rides over a field. */}
    <View testID="scan-save-footer" style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.space3) + spacing.space2, backgroundColor: tokens.screenBackground }, keyboardVisible && !busy && styles.hidden]}>
      {draft.saveError && !busy && <Text style={[styles.saveError, { color: tokens.errorText }]} accessibilityRole="alert">{draft.saveError}</Text>}
      <SwipeToSave testID="scan-swipe" label={t('expense.slideToSave')} disabled={busy} resetKey={resetKey} onComplete={(from) => { void save(from); }} />
      <Pressable accessibilityRole="button" accessibilityLabel={t('scan.save')} accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => { void save(null); }} style={styles.tapSave}>
        <Text style={[styles.tapSaveText, { color: tokens.pageAccent }]}>{t('expense.tapToSave')}</Text>
      </Pressable>
    </View>
    {overlay && <SaveSuccessOverlay testIDPrefix="scan" phase={overlay.phase === 'success' && !saved ? 'saving' : overlay.phase} origin={overlay.origin} reduceMotion={reduceMotion}
      savingLabel={t('scan.saving')} title={t('expense.savedTitle')} amount={saved ? formatRinggit(saved.amount) : ''} continueLabel={t('expense.tapToContinue')}
      announcement={saved ? t('expense.savedA11y', { title: t('expense.savedTitle'), amount: formatRinggit(saved.amount), name: saved.title, category: t(`expense.category.${saved.category}`) }) : t('expense.savedTitle')}
      onHidden={restoreForm} onContinue={onDone}
      details={(ink) => saved && <View style={styles.successRow}>
        <Ionicons name={categoryIcons[saved.category]} size={18} color={ink} />
        <Text style={[styles.successText, { color: ink }]} numberOfLines={1}>{saved.title} · {t(`expense.category.${saved.category}`)}</Text>
      </View>} />}
    <DetectedTextSheet visible={textOpen} text={result.rawText} onClose={() => setTextOpen(false)} />
  </KeyboardAvoidingView>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: spacing.space6, paddingBottom: spacing.space6, gap: spacing.space3, width: '100%', maxWidth: 568, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.space1, marginLeft: -spacing.space2 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { ...typography.screenTitle, flex: 1 },
  card: { borderWidth: 1, borderRadius: radius.radiusLg, padding: spacing.space4, gap: spacing.space3 },
  heading: { ...typography.label },
  noticeBlock: { gap: spacing.space3 },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.space2 },
  retake: { minHeight: 44, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: spacing.space2, borderWidth: 1, borderRadius: radius.radiusFull, paddingHorizontal: spacing.space4 },
  retakeText: { ...typography.label, fontWeight: '600' },
  pressed: { opacity: 0.7 },
  noticeText: { ...typography.label, fontWeight: '500', lineHeight: 19, flex: 1 },
  divider: { height: StyleSheet.hairlineWidth },
  field: { gap: spacing.space2 },
  labelRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.space2 },
  fieldLabel: { ...typography.label },
  input: { ...typography.body, borderWidth: 1, borderRadius: radius.radiusMd, paddingHorizontal: spacing.space4, paddingVertical: spacing.space3 },
  merchant: { minHeight: 50, lineHeight: 22, textAlignVertical: 'top' },
  amountControl: { minHeight: 56, borderRadius: radius.radiusMd, borderWidth: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.space4, gap: spacing.space2 },
  prefix: { ...typography.body, fontWeight: '700' },
  amountInput: { ...typography.sectionTitle, flex: 1, minHeight: 52, paddingVertical: spacing.space2 },
  error: { ...typography.label },
  noteRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.space1 },
  link: { ...typography.label, fontSize: 14 },
  textLink: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.space1 },
  footer: { paddingHorizontal: spacing.space6, paddingTop: spacing.space3, gap: spacing.space1, width: '100%', maxWidth: 568, alignSelf: 'center' },
  tapSave: { minHeight: 44, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', paddingHorizontal: spacing.space4 },
  tapSaveText: { ...typography.label, fontSize: 14 },
  successRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2, maxWidth: '100%' },
  successText: { ...typography.body, flexShrink: 1 },
  hidden: { display: 'none' },
  saveError: { ...typography.label, lineHeight: 19, textAlign: 'center' },
});
