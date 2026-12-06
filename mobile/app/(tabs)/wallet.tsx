import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, SectionList, StyleSheet, View } from 'react-native';
import type { SectionListInstance } from 'react-native';
import { Text } from '@/components/AppText';
import { BrandBand } from '@/components/BrandBand';

import { FinanceNumber } from '@/components/FinanceNumber';
import { FinanceToast } from '@/components/finance/FinanceToast';
import type { ToastMessage } from '@/components/finance/FinanceToast';
import { AllExpensesSheet } from '@/components/wallet/AllExpensesSheet';
import { ExpenseDateHeader } from '@/components/wallet/ExpenseDateHeader';
import { ExpenseHistoryRow } from '@/components/wallet/ExpenseHistoryRow';
import { DeckSwipeHint } from '@/components/home/DeckSwipeHint';
import { FinanceAttentionCard } from '@/components/wallet/FinanceAttentionCard';
import { FinanceDeck } from '@/components/wallet/FinanceDeck';
import { FinanceOverviewCard } from '@/components/wallet/FinanceOverviewCard';
import { FinanceQuickActions } from '@/components/wallet/FinanceQuickActions';
import { SpendingBreakdownCard } from '@/components/wallet/SpendingBreakdownCard';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { useFinancePlans } from '@/hooks/useFinancePlans';
import { useScrollTopOnLeave } from '@/hooks/useScrollTopOnLeave';
import { elapsedPeriodDays } from '@/lib/budgetPeriod';
import type { BudgetPeriodType, BudgetRecord } from '@/lib/budgetPeriod';
import { calculateBudgetSummary } from '@/lib/budgetSummary';
import type { PeriodExpense } from '@/lib/budgetSummary';
import { CARD_SHADES } from '@/lib/cardShades';
import { groupExpensesByDate } from '@/lib/expenseGroups';
import { expenseTotalCents, formatRinggit } from '@/lib/expenseHistory';
import type { ExpenseRecord } from '@/lib/expenseHistory';
import { MAX_PERIODS_BACK, budgetPeriodAt, clampPeriodOffset, comparisonWindow, periodLabel } from '@/lib/financePeriods';
import { supabase } from '@/lib/supabase';
import { attentionItems, calmItems, categoryChanges, periodDays, periodPace, previousTotalCents } from '@/lib/walletOverview';
import { useAuth } from '@/providers/AuthProvider';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

type WalletState = 'loading' | 'ready' | 'error';
const PAGE_SIZE = 500;
// Wallet home is a dashboard: it previews the newest expenses; the full history opens in a sheet.
const PREVIEW_LIMIT = 5;

/**
 * Wallet home, in priority order: overview (available this period) → quick actions → this period's
 * spending by category → attention items (only when actionable) → recent expenses.
 * All figures come from the existing calculations; split bills and subscriptions stay separate.
 */
export default function WalletScreen() {
  const { session } = useAuth();
  const { tokens } = useAppearance();
  const { language, t } = useI18n();
  const { saved, updated, deleted, budgetSaved, budgetRemoved, budgetPeriod } = useLocalSearchParams<{ saved?: string; updated?: string; deleted?: string; budgetSaved?: string; budgetRemoved?: string; budgetPeriod?: string }>();
  const userId = session?.user.id;
  const selectedPeriod: BudgetPeriodType = budgetPeriod === 'weekly' ? 'weekly' : 'monthly';
  // How many weeks or months back Finance shows (0 = the current one). Kept with its period type, so switching
  // Weekly/Monthly starts again at the current period without an effect.
  const [back, setBack] = useState<{ period: BudgetPeriodType; offset: number }>({ period: selectedPeriod, offset: 0 });
  const periodOffset = back.period === selectedPeriod ? back.offset : 0;
  const past = periodOffset < 0;
  const [state, setState] = useState<WalletState>('loading');
  const [periodState, setPeriodState] = useState<WalletState>('loading');
  const [budget, setBudget] = useState<BudgetRecord | null>(null);
  const [periodExpenses, setPeriodExpenses] = useState<PeriodExpense[]>([]);
  // The Categories card's comparison window (same days of the period before, or the whole period before); null = not loaded.
  const [previousExpenses, setPreviousExpenses] = useState<PeriodExpense[] | null>(null);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const requestVersion = useRef(0);
  const periodRequestVersion = useRef(0);
  const listRef = useRef<SectionListInstance>(null);
  useScrollTopOnLeave(listRef);
  const plans = useFinancePlans(userId);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const loadPeriod = useCallback(async () => {
    const version = ++periodRequestVersion.current;
    setPeriodState('loading');
    setBudget(null);
    setPeriodExpenses([]);
    setPreviousExpenses(null);
    if (!userId) { setPeriodState('error'); return; }
    const dates = budgetPeriodAt(selectedPeriod, periodOffset);
    try {
      const budgetResult = await supabase.from('budgets')
        .select('id,amount,period_type,period_start')
        .eq('user_id', userId)
        .eq('period_type', selectedPeriod)
        .eq('period_start', dates.start)
        .maybeSingle();
      if (version !== periodRequestVersion.current) return;
      if (budgetResult.error) throw budgetResult.error;
      const loaded: PeriodExpense[] = [];
      for (let offset = 0; ; offset += PAGE_SIZE) {
        const { data, error } = await supabase.from('expenses')
          .select('id,amount,category')
          .eq('user_id', userId)
          .gte('expense_date', dates.start)
          .lte('expense_date', dates.end)
          .order('id', { ascending: true })
          .range(offset, offset + PAGE_SIZE - 1);
        if (version !== periodRequestVersion.current) return;
        if (error) throw error;
        const page = (data ?? []) as PeriodExpense[];
        loaded.push(...page);
        if (page.length < PAGE_SIZE) break;
      }
      setBudget(budgetResult.data as BudgetRecord | null);
      setPeriodExpenses(loaded);
      setPeriodState('ready');
    } catch {
      if (version === periodRequestVersion.current) { setBudget(null); setPeriodExpenses([]); setPeriodState('error'); }
      return;
    }
    // One extra query for the comparison; if it fails, the card simply shows no changes.
    try {
      const compare = comparisonWindow(selectedPeriod, periodOffset, elapsedPeriodDays(dates.start, dates.end));
      const before: PeriodExpense[] = [];
      for (let offset = 0; ; offset += PAGE_SIZE) {
        const { data, error } = await supabase.from('expenses')
          .select('id,amount,category')
          .eq('user_id', userId)
          .gte('expense_date', compare.start)
          .lte('expense_date', compare.end)
          .order('id', { ascending: true })
          .range(offset, offset + PAGE_SIZE - 1);
        if (version !== periodRequestVersion.current) return;
        if (error) throw error;
        const page = (data ?? []) as PeriodExpense[];
        before.push(...page);
        if (page.length < PAGE_SIZE) break;
      }
      setPreviousExpenses(before);
    } catch { /* no comparison */ }
  }, [userId, selectedPeriod, periodOffset]);

  const loadWallet = useCallback(async (kind: 'initial' | 'refresh' = 'initial') => {
    const version = ++requestVersion.current;
    if (kind === 'refresh') setRefreshing(true);
    else setState('loading');
    if (!userId) {
      setState('error');
      setRefreshing(false);
      return;
    }
    try {
      const loaded: ExpenseRecord[] = [];
      for (let offset = 0; ; offset += PAGE_SIZE) {
        const { data, error } = await supabase.from('expenses')
          .select('id,title,amount,category,expense_date,notes,created_at')
          .eq('user_id', userId)
          .order('expense_date', { ascending: false })
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .range(offset, offset + PAGE_SIZE - 1);
        if (version !== requestVersion.current) return;
        if (error) throw error;
        const page = (data ?? []) as ExpenseRecord[];
        loaded.push(...page);
        if (page.length < PAGE_SIZE) break;
      }
      setExpenses(loaded);
      setState('ready');
    } catch {
      if (version === requestVersion.current) {
        setExpenses([]);
        setState('error');
      }
    } finally {
      if (version === requestVersion.current) setRefreshing(false);
    }
  }, [userId]);

  useFocusEffect(useCallback(() => {
    void loadWallet();
    void loadPeriod();
    return () => { ++requestVersion.current; ++periodRequestVersion.current; };
  }, [loadWallet, loadPeriod]));

  // Manage budget returns here with budgetSaved=1 only after the save was confirmed. The shared toast (the same one
  // as "Subscription saved.") shows once, then the parameter is cleared so it never shows again.
  useFocusEffect(useCallback(() => {
    if (budgetSaved !== '1' && budgetRemoved !== '1') return;
    setToast({ id: Date.now(), text: t(budgetRemoved === '1' ? 'budget.removed' : 'budget.saved') });
    router.setParams({ budgetSaved: undefined, budgetRemoved: undefined });
  }, [budgetSaved, budgetRemoved, t]));
  // Expense saved, updated or deleted: the same toast (it leaves by itself), shown once, then the parameter is cleared.
  useFocusEffect(useCallback(() => {
    const text = deleted === '1' ? t('wallet.deleted') : updated === '1' ? t('wallet.updated') : saved === '1' ? t('wallet.saved') : null;
    if (!text) return;
    setToast({ id: Date.now(), text });
    router.setParams({ saved: undefined, updated: undefined, deleted: undefined });
  }, [saved, updated, deleted, t]));

  const hasExpenses = state === 'ready' && expenses.length > 0;
  const preview = hasExpenses ? expenses.slice(0, PREVIEW_LIMIT) : [];
  // At most five rows in total, with a date header only for the days those rows cover.
  const previewSections = groupExpensesByDate(preview).map((group) => ({ ...group, key: group.date, data: group.expenses }));
  const openExpense = (expense: ExpenseRecord) => router.push({ pathname: '/expense-detail', params: { id: expense.id, budgetPeriod: selectedPeriod } });
  const totalCents = expenseTotalCents(expenses);
  const total = formatRinggit(totalCents / 100);
  const dates = budgetPeriodAt(selectedPeriod, periodOffset);
  const monthly = selectedPeriod === 'monthly';
  const label = periodLabel(selectedPeriod, dates.start, dates.end, language);
  const atLimit = periodOffset <= -MAX_PERIODS_BACK[selectedPeriod];
  const step = (by: number) => setBack({ period: selectedPeriod, offset: clampPeriodOffset(selectedPeriod, periodOffset + by) });
  const summary = calculateBudgetSummary(budget?.amount ?? null, periodExpenses, dates.start, dates.end);
  // Attention is about now (renewals, money owed, this period's budget), so an earlier period leaves it out.
  const attention = periodState === 'ready' && !past ? attentionItems({ summary, renewals: plans.renewals, owedCents: plans.owedCents }) : [];
  const calm = calmItems({ summary, renewals: plans.renewals, owedCents: plans.owedCents });
  const pace = periodPace(summary, periodDays(dates.start, dates.end), past);
  const compareWhen = t(past ? (monthly ? 'wallet.whenPrevMonthly' : 'wallet.whenPrevWeekly') : (monthly ? 'wallet.whenSameDaysMonthly' : 'wallet.whenSameDaysWeekly'));
  // The cards behind the overview, named in its swipe hint (always shown, owner decision 2026-12-06).
  const behind = [...(periodState !== 'error' ? [t('wallet.tabCategories')] : []), ...(attention.length ? [t('wallet.tabAttention')] : [])];
  const openBudget = () => router.push({ pathname: '/set-budget', params: { period: selectedPeriod } });
  const addExpense = () => router.push({ pathname: '/add-expense', params: { budgetPeriod: selectedPeriod } });

  return <><SectionList
    ref={listRef}
    style={{ backgroundColor: tokens.screenBackground }}
    contentContainerStyle={styles.content}
    sections={previewSections}
    keyExtractor={(expense) => expense.id}
    stickySectionHeadersEnabled={false}
    renderSectionHeader={({ section }) => <ExpenseDateHeader date={section.date} totalCents={section.totalCents} />}
    renderItem={({ item, index, section }) => <ExpenseHistoryRow expense={item} first={index === 0} last={index === section.data.length - 1} onPress={() => openExpense(item)} />}
    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { void loadWallet('refresh'); void loadPeriod(); }} tintColor={tokens.brandCyan} colors={[tokens.brandCyan]} accessibilityLabel={t('wallet.refreshing')} />}
    ListHeaderComponent={<View style={styles.header}>
      {/* 1. Brand band with the page title, the same as Studies and Wellbeing, so every page's deck starts at the same height. */}
      <BrandBand poof="finance" streak><Text accessibilityRole="header" style={[styles.title, { color: colors.white }]}>{t('tab.wallet')}</Text></BrandBand>

      {/* 2. Insight deck (same stacked, swipeable deck as Home): overview first, then by category, then
          needs attention only when there is something to act on. */}
      <FinanceDeck cards={[
        { key: 'overview', name: t('wallet.deckOverview'), surface: 'hero', render: (front, goTo) => <FinanceOverviewCard embedded play={front} past={past} period={selectedPeriod} summary={summary} pace={pace} state={periodState}
          memoryKey={`wallet-overview:${userId}:${selectedPeriod}:${periodOffset}`} onRetry={() => { void loadPeriod(); }} onSetBudget={openBudget}
          hint={behind.length ? <DeckSwipeHint testID="finance-deck-hint" play={front} label={t('wallet.deckHint', { names: behind.join(' · ') })} onPress={() => goTo(1)} /> : null} /> },
        // While the period reloads (for example on returning to Wallet), the category card stays in the deck with
        // a loading state, so the deck keeps its place instead of collapsing and rebuilding.
        ...(periodState !== 'error' ? [{ key: 'categories', name: t('wallet.deckCategories'), tab: t('wallet.tabCategories'), surface: 'shade' as const, shade: CARD_SHADES.navy, render: () => periodState === 'ready'
          ? <SpendingBreakdownCard embedded past={past} period={selectedPeriod} spentCents={summary.spentCents}
            categories={categoryChanges(summary.categories, previousExpenses)} previousCents={previousTotalCents(previousExpenses)} compareWhen={compareWhen} hasOlderExpenses={hasExpenses} hasBudget={!!budget} onAddExpense={addExpense} />
          : <View testID="breakdown-loading" style={styles.deckLoading}><ActivityIndicator color={colors.white} accessibilityLabel={t('budget.summaryLoading')} /></View> }] : []),
        ...(attention.length ? [{ key: 'attention', name: t('wallet.deckAttention'), tab: t('wallet.tabAttention'), surface: 'shade' as const, shade: CARD_SHADES.indigo, render: () => <FinanceAttentionCard embedded items={attention} calm={calm} period={selectedPeriod}
          onBudget={openBudget} onSubscriptions={() => router.push('/subscriptions')} onSplitBills={() => router.push('/split-bills')} /> }] : []),
      ]} />
      {/* 2b. The period the deck shows, right under it: date range and the Weekly/Monthly switch (moved from the header 2026-11-15). */}
      {/* Arrows step back through earlier weeks or months (2026-12-06, owner request); the label returns to now when tapped. */}
      <View style={styles.periodRow}>
        <View style={styles.periodNav}>
          <Pressable testID="wallet-period-prev" accessibilityRole="button" accessibilityLabel={t(monthly ? 'wallet.previousMonth' : 'wallet.previousWeek')} accessibilityState={{ disabled: atLimit }}
            disabled={atLimit} hitSlop={4} onPress={() => step(-1)} style={({ pressed }) => [styles.periodArrow, pressed && styles.pressed]}>
            <Ionicons name="chevron-back" size={20} color={atLimit ? tokens.border : tokens.screenText} />
          </Pressable>
          <Pressable testID="wallet-period-current" disabled={!past} accessibilityRole={past ? 'button' : 'text'}
            accessibilityLabel={past ? `${label}. ${t(monthly ? 'wallet.backToThisMonth' : 'wallet.backToThisWeek')}` : label} onPress={() => step(-periodOffset)} style={styles.periodLabel}>
            <Text testID="wallet-period-range" numberOfLines={1} style={[styles.range, { color: past ? tokens.pageAccent : tokens.screenText }]}>{label}</Text>
          </Pressable>
          <Pressable testID="wallet-period-next" accessibilityRole="button" accessibilityLabel={t(monthly ? 'wallet.nextMonth' : 'wallet.nextWeek')} accessibilityState={{ disabled: !past }}
            disabled={!past} hitSlop={4} onPress={() => step(1)} style={({ pressed }) => [styles.periodArrow, pressed && styles.pressed]}>
            <Ionicons name="chevron-forward" size={20} color={past ? tokens.screenText : tokens.border} />
          </Pressable>
        </View>
        <View style={[styles.periodSwitch, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
          {(['weekly', 'monthly'] as const).map((choice) => {
            const selected = selectedPeriod === choice;
            return <Pressable key={choice} accessibilityRole="button" accessibilityLabel={t(`budget.${choice}`)} accessibilityState={{ selected }}
              onPress={() => { if (!selected) router.setParams({ budgetPeriod: choice }); }}
              style={[styles.periodButton, selected && { backgroundColor: tokens.cardElevated }]}>
              <Text style={[styles.periodText, { color: selected ? tokens.cardText : tokens.cardMutedText }]}>{t(choice === 'weekly' ? 'wallet.weekShort' : 'wallet.monthShort')}</Text>
            </Pressable>;
          })}
        </View>
      </View>
      {/* 3. Compact shortcuts. */}
      <FinanceQuickActions hasBudget={!!budget} plans={plans} onAddExpense={addExpense} onAllExpenses={() => setHistoryOpen(true)}
        onScan={() => router.push({ pathname: '/scan-receipt', params: { budgetPeriod: selectedPeriod } })}
        onBudget={openBudget} onSplitBills={() => router.push('/split-bills')} onSubscriptions={() => router.push('/subscriptions')} />

      {/* 6. Recent expenses, with the all-time total as a quiet summary. */}
      <View style={styles.recentHeader}>
        <View style={styles.recentTitleRow}>
          <Text style={[styles.sectionTitle, { color: tokens.screenText }]}>{t('wallet.recent')}</Text>
          {state === 'ready' && expenses.length > PREVIEW_LIMIT && <Pressable testID="view-all-expenses" accessibilityRole="button"
            accessibilityLabel={t('wallet.viewAllA11y', { count: expenses.length })} accessibilityHint={t('wallet.viewAllHint')} onPress={() => setHistoryOpen(true)}
            style={({ pressed }) => [styles.viewAll, pressed && styles.pressed]}>
            <Text style={[styles.viewAllText, { color: tokens.pageAccent }]}>{t('wallet.viewAll', { count: expenses.length })}</Text>
            <Ionicons name="chevron-forward" size={16} color={tokens.pageAccent} />
          </Pressable>}
        </View>
        {hasExpenses && <View testID="wallet-total" accessible accessibilityRole="text" accessibilityLabel={t('wallet.totalLabel', { amount: total })} style={styles.allTime}>
          <Text style={[styles.allTimeLabel, { color: tokens.mutedText }]}>{t('wallet.allTimeShort')}</Text>
          <FinanceNumber style={[styles.allTimeValue, { color: tokens.screenText }]}>{total}</FinanceNumber>
          <Text style={[styles.allTimeLabel, { color: tokens.mutedText }]}>{expenses.length === 1 ? t('wallet.oneRecorded') : t('wallet.manyRecorded', { count: expenses.length })}</Text>
        </View>}
      </View>
    </View>}
    ListEmptyComponent={state === 'ready'
      ? <View style={[styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
          <Ionicons name="wallet-outline" size={24} color={tokens.brandCyan} />
          <Text style={[styles.cardTitle, { color: tokens.cardText }]}>{t('wallet.emptyTitle')}</Text>
          <Text style={[styles.description, { color: tokens.cardMutedText }]}>{t('wallet.emptyBody')}</Text>
        </View>
      : state === 'loading'
        ? <View style={[styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}><ActivityIndicator color={tokens.brandCyan} accessibilityLabel={t('wallet.loading')} /><Text style={[styles.description, { color: tokens.cardMutedText }]}>{t('wallet.loading')}</Text></View>
        : <View style={[styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
            <Ionicons name="alert-circle-outline" size={24} color={tokens.brandCyan} />
            <Text style={[styles.cardTitle, { color: tokens.cardText }]}>{t('wallet.loadError')}</Text>
            <Pressable accessibilityRole="button" onPress={() => { void loadWallet(); }} style={styles.retry}><Text style={[styles.retryText, { color: tokens.brandCyan }]}>{t('wallet.retry')}</Text></Pressable>
          </View>}
  />
  <AllExpensesSheet visible={historyOpen} expenses={state === 'ready' ? expenses : []} onClose={() => setHistoryOpen(false)}
    onOpenExpense={(expense) => { setHistoryOpen(false); openExpense(expense); }} />
  <FinanceToast testID="wallet-toast" toast={toast} onDone={() => setToast(null)} />
  </>;
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: spacing.space6, paddingBottom: 112 },
  header: { gap: spacing.space3, marginBottom: spacing.space3 },
  // Same rhythm as Studies and Mind: eyebrow, 12 pt, title with 8 pt below, 12 pt, deck.
  title: { ...typography.screenTitle },
  periodRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: spacing.space2, rowGap: spacing.space1 },
  periodNav: { flexDirection: 'row', alignItems: 'center', flexShrink: 1, marginLeft: -spacing.space2 },
  periodArrow: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' },
  periodLabel: { minHeight: 44, justifyContent: 'center', flexShrink: 1 },
  periodSwitch: { flexDirection: 'row', borderWidth: 1, borderRadius: radius.radiusFull, padding: 3 },
  periodButton: { minHeight: 38, minWidth: 44, paddingHorizontal: spacing.space3, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center' },
  periodText: { ...typography.label, fontWeight: '600' },
  range: { ...typography.label, fontSize: 14, fontWeight: '600' },
  // A pill, like every other short status in the app (owner report 2026-12-06).
  recentHeader: { gap: spacing.space1, marginTop: spacing.space2 },
  recentTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.space2 },
  viewAll: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 2, paddingLeft: spacing.space2 },
  viewAllText: { ...typography.label, fontWeight: '700' }, pressed: { opacity: 0.7 },
  sectionTitle: { ...typography.sectionTitle },
  allTime: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: spacing.space1 },
  allTimeLabel: { ...typography.label }, allTimeValue: { fontSize: 13 },
  deckLoading: { minHeight: 160, alignItems: 'center', justifyContent: 'center' },
  card: { alignItems: 'flex-start', borderWidth: 1, borderRadius: radius.radiusLg, padding: spacing.space5, gap: spacing.space2 },
  cardTitle: { ...typography.body, fontWeight: '700' }, description: { ...typography.body, lineHeight: 22 },
  retry: { minHeight: 44, justifyContent: 'center' }, retryText: { ...typography.body, fontWeight: '600' },
});
