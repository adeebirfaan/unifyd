import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import type React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/AppText';

import { Screen } from '@/components/Screen';
import { PrimaryButton } from '@/components/auth/PrimaryButton';
import { ConfirmDialog } from '@/components/finance/ConfirmDialog';
import { categoryIcons } from '@/components/wallet/ExpenseHistoryRow';
import { radius, spacing, typography } from '@/constants/theme';
import { useExpenseRecord } from '@/hooks/useExpenseRecord';
import { FinanceNumber } from '@/components/FinanceNumber';
import { formatExpenseDate, formatRinggit } from '@/lib/expenseHistory';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

/**
 * One expense (refined 2026-12-06, matching the split bill detail): Edit at the top right, a centred summary (category
 * icon, big amount, title, then date / category / source chips), the note in its own card, and a quiet Delete at the end
 * that still asks first (the shared `ConfirmDialog`). Queries and the delete are unchanged.
 */
export default function ExpenseDetailScreen() {
  const { id, budgetPeriod } = useLocalSearchParams<{ id?: string; budgetPeriod?: string }>();
  const { state, expense, reload } = useExpenseRecord(typeof id === 'string' ? id : undefined);
  const { session } = useAuth();
  const { tokens } = useAppearance();
  const { language, t } = useI18n();
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(false);

  async function confirmDelete() {
    if (deleting) return;
    if (!expense || !session) {
      setDeleteError(true);
      return;
    }
    setDeleting(true);
    setDeleteError(false);
    try {
      const { data, error } = await supabase.from('expenses')
        .delete()
        .eq('id', expense.id)
        .eq('user_id', session.user.id)
        .select('id')
        .maybeSingle();
      if (error || !data) {
        setDeleteError(true);
        return;
      }
      setConfirmVisible(false);
      router.replace({ pathname: '/(tabs)/wallet', params: { deleted: '1', budgetPeriod: budgetPeriod === 'weekly' ? 'weekly' : 'monthly' } });
    } catch {
      setDeleteError(true);
    } finally {
      setDeleting(false);
    }
  }

  const amount = expense ? formatRinggit(Number(expense.amount)) : '';
  const date = expense ? formatExpenseDate(expense.expense_date, language) : '';
  const period = budgetPeriod === 'weekly' ? 'weekly' : 'monthly';
  const card = [styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }];
  const chip = (icon: React.ComponentProps<typeof Ionicons>['name'], text: string, testID?: string) => <View testID={testID} style={[styles.chip, { backgroundColor: tokens.cardElevated }]}>
    <Ionicons name={icon} size={15} color={tokens.brandCyan} /><Text style={[styles.chipText, { color: tokens.cardText }]} numberOfLines={1}>{text}</Text>
  </View>;

  return <Screen>
    <View style={styles.topRow}>
      <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('common.back')} style={styles.back}><Ionicons name="arrow-back" size={22} color={tokens.screenText} /></Pressable>
      {state === 'ready' && expense && <Pressable testID="expense-edit" accessibilityRole="button" accessibilityLabel={t('expense.edit')} onPress={() => router.push({ pathname: '/edit-expense', params: { id: expense.id, budgetPeriod: period } })}
        style={({ pressed }) => [styles.textAction, pressed && styles.pressed]}>
        <Ionicons name="create-outline" size={18} color={tokens.pageAccent} /><Text style={[styles.textActionLabel, { color: tokens.pageAccent }]}>{t('expense.editShort')}</Text>
      </Pressable>}
    </View>
    <Text accessibilityRole="header" style={[styles.heading, { color: tokens.screenText }]}>{t('expense.detailTitle')}</Text>
    {state !== 'ready' || !expense ? <View style={[card, styles.stateCard]}>
      {state === 'loading' ? <><ActivityIndicator size="large" color={tokens.brandCyan} /><Text style={[styles.muted, { color: tokens.cardMutedText }]}>{t('expense.detailLoading')}</Text></> : <>
        <Ionicons name="alert-circle-outline" size={28} color={tokens.brandCyan} />
        <Text style={[styles.title, { color: tokens.cardText }]}>{state === 'notFound' ? t('expense.notFound') : t('expense.detailError')}</Text>
        <View style={styles.fullWidth}><PrimaryButton onPress={() => { void reload(); }}>{t('wallet.retry')}</PrimaryButton></View>
      </>}
    </View> : <>
      <View testID="expense-summary" style={[card, styles.hero]}>
        <View style={[styles.iconWrap, { backgroundColor: tokens.cardElevated }]}><Ionicons name={categoryIcons[expense.category]} size={26} color={tokens.brandCyan} /></View>
        <FinanceNumber fit style={[styles.amount, { color: tokens.cardText }]}>{amount}</FinanceNumber>
        <Text style={[styles.title, { color: tokens.cardText }]}>{expense.title}</Text>
        <View style={styles.chips}>
          {chip('calendar-outline', date)}
          {chip(categoryIcons[expense.category], t(`expense.category.${expense.category}`))}
          {chip(expense.entry_source === 'ocr' ? 'receipt-outline' : 'create-outline', expense.entry_source === 'ocr' ? t('expense.sourceOcr') : t('expense.sourceManual'), 'expense-source')}
        </View>
      </View>
      {expense.notes?.trim() ? <View style={card}><Text style={[styles.label, { color: tokens.cardMutedText }]}>{t('expense.detailNotes')}</Text><Text style={[styles.noteText, { color: tokens.cardText }]}>{expense.notes.trim()}</Text></View> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={t('expense.delete')} onPress={() => { setDeleteError(false); setConfirmVisible(true); }} style={({ pressed }) => [styles.delete, pressed && styles.pressed]}>
        <Ionicons name="trash-outline" size={18} color={tokens.errorText} /><Text style={[styles.deleteText, { color: tokens.errorText }]}>{t('expense.delete')}</Text>
      </Pressable>
      <ConfirmDialog testID="expense-delete-dialog" visible={confirmVisible} busy={deleting} destructive error={deleteError ? t('expense.deleteError') : null}
        title={t('expense.deleteConfirmTitle')} body={t('expense.deleteConfirmBody', { title: expense.title, amount })}
        confirmLabel={t('expense.delete')} cancelLabel={t('expense.cancel')}
        onConfirm={() => { void confirmDelete(); }} onCancel={() => { if (!deleting) setConfirmVisible(false); }} />
    </>}
  </Screen>;
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.space3 },
  back: { width: 44, height: 44, justifyContent: 'center' },
  textAction: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.space1, paddingHorizontal: spacing.space2 },
  textActionLabel: { ...typography.body, fontWeight: '600' }, pressed: { opacity: 0.6 },
  heading: { ...typography.screenTitle, marginBottom: spacing.space5 },
  card: { borderWidth: 1, borderRadius: radius.radiusLg, padding: spacing.space5, gap: spacing.space2, marginBottom: spacing.space3 },
  stateCard: { alignItems: 'flex-start', gap: spacing.space4 },
  hero: { alignItems: 'center', gap: spacing.space2, paddingVertical: spacing.space6 },
  iconWrap: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.space1 },
  amount: { ...typography.numeric, fontSize: 38, alignSelf: 'stretch', textAlign: 'center' },
  title: { ...typography.sectionTitle, lineHeight: 27, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.space2, marginTop: spacing.space2 },
  chip: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: spacing.space1, borderRadius: radius.radiusFull, paddingHorizontal: spacing.space3, maxWidth: '100%' },
  chipText: { ...typography.label, fontWeight: '600', flexShrink: 1 },
  muted: { ...typography.body }, label: { ...typography.label }, noteText: { ...typography.body, lineHeight: 23 },
  delete: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.space2, alignSelf: 'center', paddingHorizontal: spacing.space4, marginTop: spacing.space4 },
  deleteText: { ...typography.body, fontWeight: '600' },
  fullWidth: { width: '100%' },
});
