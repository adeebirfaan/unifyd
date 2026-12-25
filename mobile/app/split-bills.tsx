import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { FinanceToast } from '@/components/finance/FinanceToast';
import type { ToastMessage } from '@/components/finance/FinanceToast';
import { useCallback, useRef, useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { ActivityIndicator, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { Text } from '@/components/AppText';

import { FinanceNumber } from '@/components/FinanceNumber';
import { Screen } from '@/components/Screen';
import { AppButton } from '@/components/AppButton';
import { PrimaryButton } from '@/components/auth/PrimaryButton';
import { SplitBillRow } from '@/components/finance/SplitBillRow';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { useFocusEffect } from '@/hooks/useFocusEffect';
import { formatRinggit } from '@/lib/expenseHistory';
import { SPLIT_BILL_COLUMNS, isBillSettled, totalOutstandingCents } from '@/lib/splitBills';
import type { SplitBillRecord } from '@/lib/splitBills';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

type LoadState = 'loading' | 'ready' | 'error';
const PAGE_SIZE = 500;

/** The student's private split-bill tracker: what others still owe them, open bills first. */
export default function SplitBillsScreen() {
  const { session } = useAuth();
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const { saved, deleted } = useLocalSearchParams<{ saved?: string; deleted?: string }>();
  const userId = session?.user.id;
  const [state, setState] = useState<LoadState>('loading');
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [bills, setBills] = useState<SplitBillRecord[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const requestVersion = useRef(0);
  const [showSettled, setShowSettled] = useState(false);

  const load = useCallback(async (kind: 'initial' | 'refresh' = 'initial') => {
    const version = ++requestVersion.current;
    if (kind === 'refresh') setRefreshing(true);
    else setState('loading');
    if (!userId) { setState('error'); setRefreshing(false); return; }
    try {
      const loaded: SplitBillRecord[] = [];
      for (let offset = 0; ; offset += PAGE_SIZE) {
        const { data, error } = await supabase.from('split_bills').select(SPLIT_BILL_COLUMNS)
          .eq('user_id', userId)
          .order('bill_date', { ascending: false }).order('id', { ascending: false })
          .range(offset, offset + PAGE_SIZE - 1);
        if (version !== requestVersion.current) return;
        if (error) throw error;
        const page = (data ?? []) as SplitBillRecord[];
        loaded.push(...page);
        if (page.length < PAGE_SIZE) break;
      }
      setBills(loaded);
      setState('ready');
    } catch {
      if (version === requestVersion.current) { setBills([]); setState('error'); }
    } finally {
      if (version === requestVersion.current) setRefreshing(false);
    }
  }, [userId]);

  useFocusEffect(useCallback(() => {
    void load();
    return () => { ++requestVersion.current; };
  }, [load]));

  // Saved or deleted: the shared toast (leaves by itself), shown once, then the parameter is cleared.
  useFocusEffect(useCallback(() => {
    const text = deleted === '1' ? t('split.deleted') : saved === '1' ? t('split.saved') : null;
    if (!text) return;
    setToast({ id: Date.now(), text });
    router.setParams({ saved: undefined, deleted: undefined });
  }, [saved, deleted, t]));

  const open = bills.filter((bill) => !isBillSettled(bill.split_bill_participants));
  const settled = bills.filter((bill) => isBillSettled(bill.split_bill_participants));
  const owed = totalOutstandingCents(bills);
  const card = [styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }];
  const openBill = (bill: SplitBillRecord) => router.push({ pathname: '/split-bill', params: { id: bill.id } });

  const newBill = () => router.push('/split-bill-entry');
  const list = (rows: SplitBillRecord[]) => <View style={[styles.list, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
    {rows.map((bill, index) => <SplitBillRow key={bill.id} bill={bill} first={index === 0} onPress={() => openBill(bill)} />)}
  </View>;

  // Refined 2026-12-06: the summary on the brand gradient with New bill, open bills in one compact card,
  // settled bills folded away (as Paused on Subscriptions), and the "never contacts anyone" note at the end.
  return <View style={styles.fill}><Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { void load('refresh'); }} tintColor={tokens.brandCyan} colors={[tokens.brandCyan]} accessibilityLabel={t('split.refreshing')} />}>
    <View style={styles.topRow}>
      <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('common.back')} style={styles.back}><Ionicons name="arrow-back" size={22} color={tokens.screenText} /></Pressable>
      <Pressable testID="split-my-qr" accessibilityRole="button" accessibilityLabel={t('qr.title')} onPress={() => router.push('/payment-qr')} style={({ pressed }) => [styles.textAction, pressed && styles.pressed]}>
        <Ionicons name="qr-code-outline" size={18} color={tokens.pageAccent} /><Text style={[styles.textActionLabel, { color: tokens.pageAccent }]}>{t('qr.short')}</Text>
      </Pressable>
    </View>
    <Text accessibilityRole="header" style={[styles.title, { color: tokens.screenText }]}>{t('split.title')}</Text>

    {state === 'loading' ? <View style={card}><ActivityIndicator size="large" color={tokens.brandCyan} accessibilityLabel={t('split.loading')} /><Text style={[styles.muted, { color: tokens.cardMutedText }]}>{t('split.loading')}</Text></View>
      : state === 'error' ? <View style={card}>
        <View style={[styles.iconWrap, { backgroundColor: tokens.cardElevated }]}><Ionicons name="alert-circle-outline" size={28} color={tokens.brandCyan} /></View>
        <Text style={[styles.cardTitle, { color: tokens.cardText }]}>{t('split.loadError')}</Text>
        <View style={styles.fullWidth}><PrimaryButton onPress={() => { void load(); }}>{t('split.retry')}</PrimaryButton></View>
      </View>
        : !bills.length ? <View style={card} testID="split-bills-empty">
          <View style={[styles.iconWrap, { backgroundColor: tokens.cardElevated }]}><Ionicons name="people-outline" size={28} color={tokens.brandCyan} /></View>
          <Text style={[styles.cardTitle, { color: tokens.cardText }]}>{t('split.emptyTitle')}</Text>
          <Text style={[styles.muted, { color: tokens.cardMutedText }]}>{t('split.emptyBody')}</Text>
          <View style={styles.fullWidth}><PrimaryButton onPress={newBill}>{t('split.createFirst')}</PrimaryButton></View>
        </View>
          : <>
            <LinearGradient colors={colors.brandGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.summary} testID="split-bills-summary">
              <Text style={styles.summaryEyebrow}>{t('split.owedEyebrow')}</Text>
              <FinanceNumber fit style={styles.total}>{formatRinggit(owed / 100)}</FinanceNumber>
              <View style={styles.summaryRow}>
                <Text style={styles.count}>{open.length === 0 ? t('split.openNone') : open.length === 1 ? t('split.openOne') : t('split.openMany', { count: open.length })}</Text>
                <AppButton testID="split-new-bill" variant="onColor" compact icon="add" label={t('split.newBill')} accessibilityLabel={t('split.create')} onPress={newBill} />
              </View>
            </LinearGradient>
            {open.length > 0 && <><Text accessibilityRole="header" style={[styles.sectionTitle, { color: tokens.screenText }]}>{t('split.openSection')}</Text>{list(open)}</>}
            {settled.length > 0 && <>
              <Pressable testID="split-settled-toggle" accessibilityRole="button" accessibilityState={{ expanded: showSettled }} onPress={() => setShowSettled((value) => !value)} style={styles.foldRow}>
                <Text style={[styles.sectionTitle, styles.foldTitle, { color: tokens.screenText }]}>{t('split.settledCount', { count: settled.length })}</Text>
                <Ionicons name={showSettled ? 'chevron-up' : 'chevron-down'} size={20} color={tokens.mutedText} />
              </Pressable>
              {showSettled && list(settled)}
            </>}
          </>}
    <View style={styles.endNote}><Ionicons name="information-circle-outline" size={18} color={tokens.mutedText} /><Text style={[styles.endNoteText, { color: tokens.mutedText }]}>{t('split.helper')}</Text></View>
  </Screen>
  <FinanceToast testID="split-toast" toast={toast} onDone={() => setToast(null)} /></View>;
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.space3 },
  back: { width: 44, height: 44, justifyContent: 'center' },
  textAction: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.space1, paddingHorizontal: spacing.space2 },
  textActionLabel: { ...typography.body, fontWeight: '600' }, pressed: { opacity: 0.55 },
  title: { ...typography.screenTitle, marginBottom: spacing.space5 },
  fill: { flex: 1 },
  card: { minHeight: 220, alignItems: 'flex-start', borderWidth: 1, borderRadius: radius.radiusLg, padding: spacing.space6, gap: spacing.space3 },
  iconWrap: { width: 56, height: 56, borderRadius: radius.radiusMd, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.space2 },
  cardTitle: { ...typography.sectionTitle }, muted: { ...typography.body, lineHeight: 23 }, fullWidth: { width: '100%', marginTop: spacing.space3 },
  summary: { borderRadius: radius.radiusLg, padding: spacing.space5, gap: spacing.space1 },
  summaryEyebrow: { ...typography.label, letterSpacing: 1.5, color: 'rgba(255,255,255,0.85)', fontWeight: '700' }, total: { ...typography.numeric, fontSize: 36, color: colors.white },
  summaryRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.space3, marginTop: spacing.space2 },
  count: { ...typography.body, color: colors.white, flexShrink: 1 },
  sectionTitle: { ...typography.sectionTitle, marginTop: spacing.space6, marginBottom: spacing.space3 },
  list: { borderWidth: 1, borderRadius: radius.radiusLg, overflow: 'hidden' },
  foldRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }, foldTitle: { flex: 1 },
  endNote: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.space2, marginTop: spacing.space6 }, endNoteText: { ...typography.label, flex: 1, lineHeight: 19 },
});
