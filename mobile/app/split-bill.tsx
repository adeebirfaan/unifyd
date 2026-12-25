import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { FinanceToast } from '@/components/finance/FinanceToast';
import type { ToastMessage } from '@/components/finance/FinanceToast';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/AppButton';
import { Text } from '@/components/AppText';

import { FinanceNumber } from '@/components/FinanceNumber';
import { Screen } from '@/components/Screen';
import { PrimaryButton } from '@/components/auth/PrimaryButton';
import { ConfirmDialog } from '@/components/finance/ConfirmDialog';
import { SettlementBadge } from '@/components/finance/SplitBillRow';
import { categoryIcons } from '@/components/wallet/ExpenseHistoryRow';
import { categoryPalette, colors, radius, spacing, typography } from '@/constants/theme';
import { useFocusEffect } from '@/hooks/useFocusEffect';
import { formatExpenseDate, formatRinggit } from '@/lib/expenseHistory';
import { SPLIT_BILL_COLUMNS, collectedCents, isBillSettled, orderParticipants, outstandingCents, sharesMismatch, unpaidCount } from '@/lib/splitBills';
import type { ParticipantRecord, SplitBillRecord } from '@/lib/splitBills';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import { OnShadeAppearance, useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

type LoadState = 'loading' | 'ready' | 'error' | 'notFound';

/**
 * One split bill: who owes what, manual paid/unpaid marking, edit, and delete. Refined 2026-12-06: a progress bar of
 * what is back, one line per person with a Paid / Mark paid pill, "Mark everyone paid", Edit at the top right and
 * Delete at the end. The summary is on the brand gradient, as on the Split bills list (2026-12-25). Unifyd never contacts the people on the bill: the send button on an unpaid person opens a
 * request picture that the student shares themselves (`/split-request`, 2026-12-22).
 */
export default function SplitBillDetailScreen() {
  const { id: idParam, updated } = useLocalSearchParams<{ id?: string; updated?: string }>();
  const id = typeof idParam === 'string' ? idParam : undefined;
  const { session } = useAuth();
  const userId = session?.user.id;
  const { tokens } = useAppearance();
  const { language, t } = useI18n();
  const [state, setState] = useState<LoadState>('loading');
  const [bill, setBill] = useState<SplitBillRecord | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markError, setMarkError] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  const requestVersion = useRef(0);

  const load = useCallback(async (quiet = false) => {
    const version = ++requestVersion.current;
    if (!quiet) setState('loading');
    if (!userId || !id) { setState(id ? 'error' : 'notFound'); return; }
    try {
      const { data, error } = await supabase.from('split_bills').select(SPLIT_BILL_COLUMNS).eq('id', id).eq('user_id', userId).maybeSingle();
      if (version !== requestVersion.current) return;
      if (error) throw error;
      if (!data) { setBill(null); setState('notFound'); return; }
      setBill(data as SplitBillRecord);
      setState('ready');
    } catch { if (version === requestVersion.current) setState('error'); }
  }, [id, userId]);

  useFocusEffect(useCallback(() => {
    void load();
    return () => { ++requestVersion.current; };
  }, [load]));

  // "Changes saved": the shared toast (leaves by itself), shown once, then the parameter is cleared.
  const [toast, setToast] = useState<ToastMessage | null>(null);
  useFocusEffect(useCallback(() => {
    if (updated !== '1') return;
    setToast({ id: Date.now(), text: t('split.updated') });
    router.setParams({ updated: undefined });
  }, [updated, t]));

  async function toggleSettled(participant: ParticipantRecord) {
    if (!bill || participant.is_self || busyId) return;
    setBusyId(participant.id);
    setMarkError(false);
    const settling = !participant.is_settled;
    try {
      // Whole shares only: a person is either unpaid or fully settled.
      const { data, error } = await supabase.from('split_bill_participants')
        .update({ is_settled: settling, settled_at: settling ? new Date().toISOString() : null })
        .eq('id', participant.id).eq('split_bill_id', bill.id).select('id').maybeSingle();
      if (error || !data) { setMarkError(true); return; }
      await load(true);
    } catch { setMarkError(true); }
    finally { setBusyId(null); }
  }

  // Everyone who still owes is marked paid in one update (whole shares, as one at a time).
  async function markAllPaid() {
    if (!bill || busyId) return;
    setBusyId('all');
    setMarkError(false);
    try {
      const { error } = await supabase.from('split_bill_participants')
        .update({ is_settled: true, settled_at: new Date().toISOString() })
        .eq('split_bill_id', bill.id).eq('is_self', false).eq('is_settled', false).select('id');
      if (error) { setMarkError(true); return; }
      await load(true);
    } catch { setMarkError(true); }
    finally { setBusyId(null); }
  }

  async function confirmDelete() {
    if (!bill || !userId || deleting) return;
    setDeleting(true);
    setDeleteError(false);
    try {
      // Participants are removed with the bill by the database cascade.
      const { data, error } = await supabase.from('split_bills').delete().eq('id', bill.id).eq('user_id', userId).select('id').maybeSingle();
      if (error || !data) { setDeleteError(true); return; }
      setConfirming(false);
      router.dismissTo({ pathname: '/split-bills', params: { deleted: '1' } });
    } catch { setDeleteError(true); }
    finally { setDeleting(false); }
  }

  const card = [styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }];
  const owed = bill ? outstandingCents(bill.split_bill_participants) : 0;
  const settled = bill ? isBillSettled(bill.split_bill_participants) : false;
  const progress = bill ? collectedCents(bill.split_bill_participants) : { collected: 0, expected: 0 };
  const unpaid = bill ? unpaidCount(bill.split_bill_participants) : 0;
  const edit = () => { if (bill) router.push({ pathname: '/split-bill-entry', params: { id: bill.id } }); };

  return <View style={styles.root}><Screen>
    <View style={styles.topRow}>
      <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('common.back')} style={styles.back}><Ionicons name="arrow-back" size={22} color={tokens.screenText} /></Pressable>
      {state === 'ready' && bill && <Pressable testID="split-edit" accessibilityRole="button" accessibilityLabel={t('split.edit')} onPress={edit} style={({ pressed }) => [styles.textAction, pressed && styles.pressed]}>
        <Ionicons name="create-outline" size={18} color={tokens.pageAccent} /><Text style={[styles.textActionLabel, { color: tokens.pageAccent }]}>{t('split.editShort')}</Text>
      </Pressable>}
    </View>
    <Text accessibilityRole="header" style={[styles.heading, { color: tokens.screenText }]}>{t('split.detailTitle')}</Text>
    {state !== 'ready' || !bill ? <View style={card}>
      {state === 'loading' ? <><ActivityIndicator size="large" color={tokens.brandCyan} /><Text style={[styles.muted, { color: tokens.cardMutedText }]}>{t('split.detailLoading')}</Text></> : <>
        <Ionicons name="alert-circle-outline" size={28} color={tokens.brandCyan} />
        <Text style={[styles.cardTitle, { color: tokens.cardText }]}>{state === 'notFound' ? t('split.notFound') : t('split.detailError')}</Text>
        <View style={styles.fullWidth}><PrimaryButton onPress={() => { void load(); }}>{t('split.retry')}</PrimaryButton></View>
      </>}
    </View> : <>
      <OnShadeAppearance shade={colors.brandBlue}><LinearGradient colors={colors.brandGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.summary} testID="split-bill-summary">
        <View style={styles.badgeRow}>
          <SettlementBadge settled={settled} />
          {bill.category && <View style={styles.categoryRow}><View style={styles.categoryIcon}><Ionicons name={categoryIcons[bill.category]} size={15} color={categoryPalette[bill.category]} /></View><Text style={[styles.category, styles.onBlue]}>{t(`expense.category.${bill.category}`)}</Text></View>}
        </View>
        <Text style={[styles.cardTitle, styles.onBlue]}>{bill.title}</Text>
        <FinanceNumber fit style={[styles.amount, styles.onBlue]}>{formatRinggit(Number(bill.total_amount))}</FinanceNumber>
        <View style={styles.infoRow}><Ionicons name="calendar-outline" size={17} color={colors.white} /><Text style={[styles.info, styles.onBlue]}>{formatExpenseDate(bill.bill_date, language)}</Text></View>
        {bill.notes?.trim() ? <Text style={[styles.notes, styles.onBlue]}>{bill.notes.trim()}</Text> : null}
        {/* What is back so far, as a bar plus words (never the bar alone). */}
        <View style={styles.progressBlock}>
          <View style={styles.track} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <View style={[styles.fill, { width: `${progress.expected ? Math.round((progress.collected / progress.expected) * 100) : 100}%` }]} />
          </View>
          <Text testID="split-bill-progress" style={[styles.progressText, styles.onBlue]}>{t('split.collected', { collected: formatRinggit(progress.collected / 100), expected: formatRinggit(progress.expected / 100) })}</Text>
        </View>
        <Text testID="split-bill-outstanding" style={[styles.outstanding, styles.onBlue]}>{owed > 0 ? t('split.stillOwed', { amount: formatRinggit(owed / 100) }) : t('split.allPaid')}</Text>
        {sharesMismatch(bill) && <View style={styles.infoRow}><Ionicons name="warning-outline" size={18} color={colors.white} /><Text style={[styles.info, styles.onBlue]}>{t('split.mismatch')}</Text></View>}
      </LinearGradient></OnShadeAppearance>

      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: tokens.screenText }]}>{t('split.people')}</Text>
      {markError && <Text style={[styles.error, { color: tokens.errorText }]} accessibilityRole="alert">{t('split.markError')}</Text>}
      <View style={[styles.people, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
        {orderParticipants(bill.split_bill_participants).map((participant, index) => {
          const name = participant.is_self ? t('split.you') : participant.participant_name;
          const busy = busyId === participant.id;
          return <View key={participant.id} testID={`split-participant-${participant.is_self ? 'self' : participant.participant_name}`} style={[styles.person, index > 0 && { borderTopWidth: 1, borderTopColor: tokens.border }]}>
            <View style={[styles.initial, { backgroundColor: participant.is_self ? tokens.brandBlue : tokens.cardElevated }]}><Text style={[styles.initialText, { color: participant.is_self ? colors.white : tokens.cardText }]}>{name.slice(0, 1).toLocaleUpperCase()}</Text></View>
            <View style={styles.personMain}>
              <Text style={[styles.personName, { color: tokens.cardText }]} numberOfLines={1}>{name}</Text>
              <FinanceNumber style={[styles.share, { color: tokens.cardMutedText }]}>{formatRinggit(Number(participant.share_amount))}</FinanceNumber>
            </View>
            {!participant.is_self && !participant.is_settled && <Pressable accessibilityRole="button" accessibilityLabel={t('request.sendTo', { name })} hitSlop={4} onPress={() => router.push({ pathname: '/split-request', params: { bill: bill.id, person: participant.id } })}
              style={({ pressed }) => [styles.send, { backgroundColor: tokens.brandBlue }, pressed && styles.pressed]}>
              <Ionicons name="paper-plane" size={16} color={colors.white} />
            </Pressable>}
            {participant.is_self ? <View style={styles.statusRow}><Ionicons name="checkmark-circle-outline" size={16} color={tokens.successText} /><Text style={[styles.statusText, { color: tokens.cardMutedText }]}>{t('split.youPaid')}</Text></View>
              : <Pressable accessibilityRole="button" accessibilityLabel={t(participant.is_settled ? 'split.markUnpaidLabel' : 'split.markPaidLabel', { name })} accessibilityState={{ disabled: !!busyId, busy }} disabled={!!busyId} hitSlop={4} onPress={() => { void toggleSettled(participant); }}
                style={({ pressed }) => [styles.pill, participant.is_settled ? { backgroundColor: tokens.cardElevated, borderColor: tokens.cardElevated } : { borderColor: tokens.pageAccent }, (pressed || (!!busyId && !busy)) && styles.pressed]}>
                {busy ? <ActivityIndicator size="small" color={tokens.brandCyan} /> : <Ionicons name={participant.is_settled ? 'checkmark-circle' : 'ellipse-outline'} size={16} color={participant.is_settled ? tokens.successText : tokens.pageAccent} />}
                <Text style={[styles.pillText, { color: participant.is_settled ? tokens.successText : tokens.pageAccent }]}>{participant.is_settled ? t('split.paid') : t('split.markPaidShort')}</Text>
              </Pressable>}
          </View>;
        })}
      </View>
      {unpaid > 0 && <View style={styles.sendHint}><Ionicons name="paper-plane" size={14} color={tokens.pageAccent} /><Text style={[styles.sendHintText, { color: tokens.mutedText }]}>{t('request.hint')}</Text></View>}
      {unpaid > 1 && <AppButton testID="split-mark-all" variant="secondary" onPage icon="checkmark-done-outline" label={t('split.markAllPaid')} loading={busyId === 'all'} disabled={!!busyId && busyId !== 'all'} onPress={() => { void markAllPaid(); }} style={styles.markAll} />}

      <AppButton variant="danger" onPage icon="trash-outline" label={t('split.delete')} onPress={() => { setDeleteError(false); setConfirming(true); }} style={styles.delete} />
      <ConfirmDialog testID="split-delete-dialog" visible={confirming} busy={deleting} destructive error={deleteError ? t('split.deleteError') : null}
        title={t('split.deleteTitle')} body={t('split.deleteBody', { title: bill.title })} confirmLabel={t('split.delete')} cancelLabel={t('split.cancel')}
        onConfirm={() => { void confirmDelete(); }} onCancel={() => { if (!deleting) setConfirming(false); }} />
    </>}
  </Screen>
  <FinanceToast testID="split-toast" toast={toast} onDone={() => setToast(null)} /></View>;
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.space3 },
  back: { width: 44, height: 44, justifyContent: 'center' },
  textAction: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.space1, paddingHorizontal: spacing.space2 },
  textActionLabel: { ...typography.body, fontWeight: '600' }, pressed: { opacity: 0.55 },
  heading: { ...typography.screenTitle, marginBottom: spacing.space5 },
  root: { flex: 1 },
  card: { borderWidth: 1, borderRadius: radius.radiusLg, padding: spacing.space5, gap: spacing.space3, alignItems: 'flex-start' },
  summary: { borderRadius: radius.radiusLg, padding: spacing.space5, gap: spacing.space3, alignItems: 'flex-start' }, onBlue: { color: colors.white },
  muted: { ...typography.body }, cardTitle: { ...typography.sectionTitle, lineHeight: 27 }, fullWidth: { width: '100%' },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.space3 },
  // A white circle keeps the category colour readable on the blue card.
  categoryIcon: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white },
  categoryRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space1 }, category: { ...typography.label },
  amount: { ...typography.numeric, fontSize: 34 }, infoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2 }, info: { ...typography.body, flexShrink: 1 },
  notes: { ...typography.body, lineHeight: 23 },
  progressBlock: { alignSelf: 'stretch', gap: spacing.space2, marginTop: spacing.space1 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.3)' }, fill: { height: 8, borderRadius: 4, backgroundColor: colors.white },
  progressText: { ...typography.label }, outstanding: { ...typography.body, fontWeight: '700' },
  sectionTitle: { ...typography.sectionTitle, marginTop: spacing.space6, marginBottom: spacing.space3 }, error: { ...typography.label, marginBottom: spacing.space3 },
  people: { borderWidth: 1, borderRadius: radius.radiusLg, paddingHorizontal: spacing.space4 },
  person: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: spacing.space3, paddingVertical: spacing.space3 },
  initial: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }, initialText: { ...typography.body, fontWeight: '700' },
  personMain: { flex: 1, gap: 2 }, personName: { ...typography.body, fontWeight: '600' }, share: { fontSize: 14 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space1, flexShrink: 1, maxWidth: '50%' }, statusText: { ...typography.label, flexShrink: 1 },
  pill: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: spacing.space1, borderWidth: 1, borderRadius: radius.radiusFull, paddingHorizontal: spacing.space3 },
  pillText: { ...typography.label, fontWeight: '700' },
  send: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  sendHint: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2, marginTop: spacing.space3 }, sendHintText: { ...typography.label, flex: 1 },
  markAll: { marginTop: spacing.space4 },
  delete: { marginTop: spacing.space6 },
});
