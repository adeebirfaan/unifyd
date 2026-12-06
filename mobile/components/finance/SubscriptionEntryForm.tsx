import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useRef, useState } from 'react';
import { AccessibilityInfo, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Text, TextInput } from '@/components/AppText';
import { financeFontStyle } from '@/components/FinanceNumber';
import type { ScrollViewInstance, TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SubscriptionSavedOverlay } from '@/components/finance/SubscriptionSavedOverlay';
import type { OverlayPhase, SavedSummary } from '@/components/finance/SubscriptionSavedOverlay';
import { NO_CATEGORY, reminderDaysLabel, validateSubscription } from '@/components/finance/SubscriptionForm';
import type { SubscriptionFieldErrors } from '@/components/finance/SubscriptionForm';
import { SubscriptionNameField } from '@/components/finance/SubscriptionNameField';
import { SwipeToSave } from '@/components/finance/SwipeToSave';
import type { SwipeOrigin } from '@/components/finance/SwipeToSave';
import { SelectionField } from '@/components/profile/SelectionField';
import { ExpenseDatePicker } from '@/components/wallet/ExpenseDatePicker';
import { ExpenseTextField } from '@/components/wallet/ExpenseTextField';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { EXPENSE_CATEGORIES, localDateISO } from '@/lib/expenseForm';
import type { ExpenseCategory } from '@/lib/expenseForm';
import { formatRinggit } from '@/lib/expenseHistory';
import { canRetryReminder } from '@/lib/subscriptionCreate';
import type { CreateResult } from '@/lib/subscriptionCreate';
import { REMINDER_ISSUE_TEXT } from '@/lib/subscriptionReminders';
import type { SubscriptionReminderIssue } from '@/lib/subscriptionReminders';
import { BILLING_FREQUENCIES, REMINDER_DAY_CHOICES, isReminderDays } from '@/lib/subscriptions';
import type { BillingFrequency, SubscriptionInput, SubscriptionRecord } from '@/lib/subscriptions';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

type Section = 'identity' | 'billing';
type Overlay = { phase: OverlayPhase; origin: SwipeOrigin | null } | null;

/**
 * Add and Edit subscription share this one form (refined 2026-12-06, owner request: the add form was too long and
 * Edit was a different, longer form with a plain button).
 * - Card 1, the plan: the name (suggestions and brand icon), a big RM amount, and the billing frequency chips.
 * - Card 2, compact rows: next billing date, the reminder switch (its timing row only while it is on), category,
 *   and a note that opens on tap.
 * - A footer on the page background (as Manage budget): the app's slide to save, and "Or tap to save" (hidden while the keyboard is open).
 * Saving validates first; only a valid form opens the blue overlay, which shows the checkmark only after `onSave`
 * confirms the row. A failed save closes it and keeps every value. A saved row is never written again from this
 * screen: a failed reminder is retried on its own. Edit keeps the plan's paused or active state.
 */
export function SubscriptionEntryForm({ initial, onBack, onSave, onRetryReminder, onContinue, onDelete }: {
  initial?: SubscriptionRecord;
  onBack: () => void;
  onSave: (input: SubscriptionInput) => Promise<CreateResult>;
  onRetryReminder: (input: SubscriptionInput) => Promise<SubscriptionReminderIssue>;
  onContinue: (issue: SubscriptionReminderIssue) => void;
  onDelete?: () => void;
}) {
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const keyboardVisible = useKeyboardVisible();
  const [name, setName] = useState(initial?.name ?? '');
  const [amountText, setAmountText] = useState(initial ? Number(initial.amount).toFixed(2) : '');
  const [category, setCategory] = useState<ExpenseCategory | null>(initial?.category ?? null);
  const [frequency, setFrequency] = useState<BillingFrequency | null>(initial?.billing_frequency ?? 'monthly');
  const [nextDate, setNextDate] = useState(initial?.next_billing_date ?? localDateISO());
  const [reminderDays, setReminderDays] = useState(initial && isReminderDays(initial.reminder_days_before) ? initial.reminder_days_before : 3);
  const [notificationsEnabled, setNotificationsEnabled] = useState(initial?.notifications_enabled ?? true);
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [notesOpen, setNotesOpen] = useState(!!initial?.notes?.trim());
  const [errors, setErrors] = useState<SubscriptionFieldErrors>({});
  const [saveError, setSaveError] = useState(false);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [saved, setSaved] = useState<{ input: SubscriptionInput; issue: SubscriptionReminderIssue } | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const scroll = useRef<ScrollViewInstance>(null);
  const amountInput = useRef<TextInputInstance>(null);
  const sectionY = useRef<Partial<Record<Section, number>>>({});
  // Set from a valid submit until it fails; never cleared after a confirmed save. Blocks duplicate writes.
  const submitting = useRef(false);
  const busy = overlay !== null;
  const reminderChoices: number[] = [...REMINDER_DAY_CHOICES];
  if (!reminderChoices.includes(reminderDays)) reminderChoices.push(reminderDays);

  const clear = (field: keyof SubscriptionFieldErrors) => setErrors((current) => ({ ...current, [field]: undefined }));

  function submit(origin: SwipeOrigin | null) {
    if (submitting.current) return;
    const { errors: next, input } = validateSubscription({ name, amountText, category, frequency, nextDate, reminderDays, notificationsEnabled, isActive: initial?.is_active ?? true, notes }, t);
    setErrors(next);
    setSaveError(false);
    if (!input) {
      // The slider springs back, and the first invalid section scrolls into view.
      setResetKey((key) => key + 1);
      const first: Section = next.name || next.amount || next.frequency ? 'identity' : 'billing';
      scroll.current?.scrollTo({ y: Math.max(0, (sectionY.current[first] ?? 0) - spacing.space4), animated: !reduceMotion });
      AccessibilityInfo.announceForAccessibility(t('subscription.fixErrors'));
      return;
    }
    submitting.current = true;
    Keyboard.dismiss();
    setOverlay({ phase: 'saving', origin });
    void (async () => {
      const result = await onSave(input).catch((): CreateResult => ({ saved: false }));
      if (result.saved) {
        setSaved({ input, issue: result.reminderIssue });
        setOverlay((current) => current && { ...current, phase: 'success' });
      } else {
        submitting.current = false;
        setOverlay((current) => current && { ...current, phase: 'failed' });
      }
    })();
  }

  // After a failed save the overlay has shrunk away: the form is back, unchanged, with the slider reset.
  const restoreForm = useCallback(() => {
    setOverlay(null);
    setSaveError(true);
    setResetKey((key) => key + 1);
  }, []);

  async function retryReminder() {
    if (!saved || retrying) return;
    setRetrying(true);
    const issue = await onRetryReminder(saved.input).catch((): SubscriptionReminderIssue => 'error');
    setSaved({ ...saved, issue });
    setRetrying(false);
  }

  const summary: SavedSummary | null = saved && {
    name: saved.input.name,
    amount: formatRinggit(saved.input.amount),
    frequency: t(`subscription.frequency.${saved.input.billing_frequency}`),
    // Only a reminder that was wanted but could not be set is mentioned on the success screen.
    reminder: saved.input.notifications_enabled && saved.issue
      ? { text: t(`subscription.reminderShort.${saved.issue}`), label: t(REMINDER_ISSUE_TEXT[saved.issue]), issue: true, canRetry: canRetryReminder(saved.issue) }
      : { text: '', label: '', issue: false, canRetry: false },
  };

  const card = [styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }];
  const divider = <View style={[styles.divider, { backgroundColor: tokens.border }]} />;

  return <KeyboardAvoidingView style={[styles.fill, { backgroundColor: tokens.screenBackground }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView ref={scroll} style={styles.fill} contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.space2 }]} keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}>
      <View style={styles.header}>
        <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={t('common.back')} style={styles.back}><Ionicons name="arrow-back" size={22} color={tokens.screenText} /></Pressable>
        <Text accessibilityRole="header" style={[styles.title, { color: tokens.screenText }]} numberOfLines={1}>{initial ? t('subscription.edit') : t('subscription.add')}</Text>
      </View>

      {/* 1. The plan: name, a big amount, and how often it bills. */}
      <View onLayout={(event) => { sectionY.current.identity = event.nativeEvent.layout.y; }} style={card}>
        <SubscriptionNameField value={name} onChangeText={(value) => { setName(value); clear('name'); }} error={errors.name} />
        {divider}
        <Pressable accessible={false} onPress={() => amountInput.current?.focus()} style={styles.amountRow}>
          <Text style={[styles.currency, financeFontStyle, { color: tokens.cardMutedText }]}>RM</Text>
          <TextInput ref={amountInput} value={amountText} onChangeText={(value) => { setAmountText(value); clear('amount'); }} placeholder="0.00" placeholderTextColor={tokens.cardMutedText}
            keyboardType="decimal-pad" selectionColor={tokens.brandCyan} accessibilityLabel={t('subscription.amount')} style={[styles.amountInput, financeFontStyle, { color: tokens.cardText }]} />
        </Pressable>
        {errors.amount && <Text style={[styles.error, { color: tokens.cardErrorText }]} accessibilityRole="alert">{errors.amount}</Text>}
        {/* One segmented row, as Manage budget's period switch; short words so all four fit on a phone. */}
        <View role="radiogroup" accessibilityLabel={t('subscription.frequency')} style={[styles.segments, { backgroundColor: tokens.cardElevated, borderColor: tokens.border }]}>
          {BILLING_FREQUENCIES.map((id) => {
            const selected = frequency === id;
            return <Pressable key={id} accessibilityRole="radio" accessibilityLabel={t(`subscription.frequency.${id}`)} aria-checked={selected} onPress={() => { setFrequency(id); clear('frequency'); }}
              style={[styles.segment, selected && { backgroundColor: tokens.cardBackground, borderColor: tokens.brandCyan }]}>
              <Text style={[styles.segmentText, { color: selected ? tokens.brandCyan : tokens.cardMutedText }]} numberOfLines={1}>{t(`subscription.frequencyShort.${id}`)}</Text>
            </Pressable>;
          })}
        </View>
        {errors.frequency && <Text style={[styles.error, { color: tokens.cardErrorText }]} accessibilityRole="alert">{errors.frequency}</Text>}
      </View>

      {/* 2. Compact rows: when it bills next, the reminder, and optional details. */}
      <View onLayout={(event) => { sectionY.current.billing = event.nativeEvent.layout.y; }} style={[card, styles.rowsCard]}>
        <ExpenseDatePicker variant="row" value={nextDate} onChange={(value) => { setNextDate(value); clear('date'); }} error={errors.date} label={t('subscription.nextDate')} pickerTitle={t('subscription.nextDatePicker')} />
        {divider}
        <View style={styles.toggleRow}>
          <Ionicons name="notifications-outline" size={18} color={tokens.brandCyan} />
          <Text style={[styles.toggleLabel, { color: tokens.cardText }]}>{t('subscription.notifications')}</Text>
          <Switch testID="subscription-notifications" accessibilityLabel={t('subscription.notifications')} value={notificationsEnabled} onValueChange={setNotificationsEnabled}
            trackColor={{ false: tokens.cardElevated, true: tokens.brandBlue }} thumbColor={colors.white} ios_backgroundColor={tokens.cardElevated} />
        </View>
        {notificationsEnabled && <>
          {divider}
          <SelectionField variant="row" label={t('subscription.reminderTiming')} labelOnCard value={String(reminderDays)} placeholder={reminderDaysLabel(3, t)} options={reminderChoices.map((days) => ({ id: String(days), label: reminderDaysLabel(days, t) }))} onSelect={(id) => setReminderDays(Number(id))} />
        </>}
        {divider}
        <SelectionField variant="row" label={t('subscription.category')} labelOnCard value={category ?? NO_CATEGORY} placeholder={t('subscription.categoryNone')} options={[{ id: NO_CATEGORY, label: t('subscription.categoryNone') }, ...EXPENSE_CATEGORIES.map((id) => ({ id, label: t(`expense.category.${id}`) }))]} onSelect={(id) => setCategory(id === NO_CATEGORY ? null : id as ExpenseCategory)} />
        {divider}
        {notesOpen ? <View style={styles.notes}><ExpenseTextField label={t('subscription.notes')} value={notes} onChangeText={setNotes} placeholder={t('subscription.notesPlaceholder')} multiline maxLength={1000} /></View>
          : <Pressable testID="subscription-note-add" accessibilityRole="button" accessibilityLabel={t('subscription.addNote')} onPress={() => setNotesOpen(true)} style={({ pressed }) => [styles.noteRow, pressed && styles.pressed]}>
            <Ionicons name="add" size={18} color={tokens.pageAccent} /><Text style={[styles.noteText, { color: tokens.pageAccent }]}>{t('subscription.addNote')}</Text>
          </Pressable>}
      </View>
      {notificationsEnabled && <Text style={[styles.hint, { color: tokens.mutedText }]}>{t('subscription.notificationsHint')}</Text>}

      {/* Edit only: delete stays quiet at the end and still asks first (the dialog lives on the screen). */}
      {onDelete && <Pressable accessibilityRole="button" accessibilityLabel={t('subscription.delete')} onPress={onDelete} style={({ pressed }) => [styles.delete, pressed && styles.pressed]}>
        <Ionicons name="trash-outline" size={18} color={tokens.errorText} /><Text style={[styles.deleteText, { color: tokens.errorText }]}>{t('subscription.delete')}</Text>
      </Pressable>}
    </ScrollView>

    {/* The save footer stays behind the keyboard (hidden while it is open) instead of riding up over the fields.
        Scrolling dismisses the keyboard, so the footer is back as the student scrolls down to save. */}
    <View testID="subscription-save-footer" style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.space3) + spacing.space2, backgroundColor: tokens.screenBackground }, keyboardVisible && !busy && styles.hidden]}>
      <View style={styles.footerInner}>
        {saveError && <Text testID="subscription-save-error" style={[styles.saveError, { color: tokens.errorText }]} accessibilityRole="alert">{t('subscription.saveError')}</Text>}
        <SwipeToSave testID="subscription-swipe" label={t('subscription.slideToSave')} disabled={busy} resetKey={resetKey} onComplete={submit} />
        <Pressable accessibilityRole="button" accessibilityLabel={t('subscription.tapToSaveLabel')} accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => submit(null)} style={styles.tapSave}>
          <Text style={[styles.tapSaveText, { color: tokens.pageAccent }]}>{t('subscription.tapToSave')}</Text>
        </Pressable>
      </View>
    </View>

    {overlay && <SubscriptionSavedOverlay updated={!!initial} phase={overlay.phase} origin={overlay.origin} summary={summary} retrying={retrying} reduceMotion={reduceMotion}
      onContinue={() => onContinue(saved?.issue ?? '')} onRetryReminder={() => { void retryReminder(); }} onHidden={restoreForm} />}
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
  rowsCard: { paddingVertical: spacing.space2, gap: spacing.space2 },
  divider: { height: StyleSheet.hairlineWidth },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2 },
  currency: { fontSize: 22 }, amountInput: { flex: 1, minWidth: 0, fontSize: 38, minHeight: 56, paddingVertical: 0 },
  segments: { flexDirection: 'row', borderWidth: 1, borderRadius: radius.radiusFull, padding: 3, gap: 2 },
  segment: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.radiusFull, borderWidth: 1, borderColor: 'transparent', paddingHorizontal: 2 },
  segmentText: { ...typography.label, fontWeight: '600' },
  toggleRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.space3 },
  toggleLabel: { ...typography.body, flex: 1 },
  notes: { paddingVertical: spacing.space2 },
  noteRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.space2 },
  noteText: { ...typography.body, fontWeight: '600' },
  hint: { ...typography.label, lineHeight: 18, paddingHorizontal: spacing.space1 },
  delete: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.space2, alignSelf: 'center', paddingHorizontal: spacing.space4, marginTop: spacing.space4 },
  deleteText: { ...typography.body, fontWeight: '600' },
  pressed: { opacity: 0.6 },
  error: { ...typography.label },
  hidden: { display: 'none' },
  footer: { paddingHorizontal: spacing.space6, paddingTop: spacing.space3 },
  footerInner: { gap: spacing.space1, width: '100%', maxWidth: 520, alignSelf: 'center' },
  saveError: { ...typography.label, lineHeight: 19, textAlign: 'center' },
  tapSave: { minHeight: 44, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', paddingHorizontal: spacing.space4 },
  tapSaveText: { ...typography.label, fontSize: 14 },
});
