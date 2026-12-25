import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, SectionList, StyleSheet, View } from 'react-native';
import type { SectionListInstance } from 'react-native';
import { buttonColors, buttonStyle } from '@/components/AppButton';
import { Text } from '@/components/AppText';
import { BrandBand } from '@/components/BrandBand';

import { FinanceToast } from '@/components/finance/FinanceToast';
import type { ToastMessage } from '@/components/finance/FinanceToast';
import { AllExpensesSheet } from '@/components/wallet/AllExpensesSheet';
import { ExpenseHistoryRow } from '@/components/wallet/ExpenseHistoryRow';
import { DeckSwipeHint } from '@/components/home/DeckSwipeHint';
import { FinanceDeck } from '@/components/wallet/FinanceDeck';
import { FinanceOverviewCard } from '@/components/wallet/FinanceOverviewCard';
import { FinancePeriodPill } from '@/components/wallet/FinancePeriodPill';
import { FinanceQuickActions } from '@/components/wallet/FinanceQuickActions';
import { SpendingBreakdownCard } from '@/components/wallet/SpendingBreakdownCard';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { useFinancePlans } from '@/hooks/useFinancePlans';
import { useFocusEffect } from '@/hooks/useFocusEffect';
import { useScrollTopOnLeave } from '@/hooks/useScrollTopOnLeave';
import { elapsedPeriodDays } from '@/lib/budgetPeriod';
import type { BudgetPeriodType, BudgetRecord } from '@/lib/budgetPeriod';
import { calculateBudgetSummary } from '@/lib/budgetSummary';
import type { PeriodExpense } from '@/lib/budgetSummary';
import { CARD_SHADES } from '@/lib/cardShades';
import type { ExpenseRecord } from '@/lib/expenseHistory';
import { MAX_PERIODS_BACK, budgetPeriodAt, clampPeriodOffset, comparisonWindow, periodLabel } from '@/lib/financePeriods';
import { supabase } from '@/lib/supabase';
import { categoryChanges, periodDays, periodPace, previousTotalCents } from '@/lib/walletOverview';
import { useAuth } from '@/providers/AuthProvider';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

type WalletState = 'loading' | 'ready' | 'error';
const PAGE_SIZE = 500;
// Wallet home is a dashboard: it previews the three newest expenses (2026-12-22, was five with day headers);
// the full history, with its day headers, search and the all-time total, opens in a sheet ("See all", shown whenever there is an expense).
const PREVIEW_LIMIT = 3;

/**
 * Wallet home, in priority order: the deck (overview, spending by category) → shortcuts → recent expenses.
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
  // The period whose figures are on screen: coming back to it keeps them while they are read again (2026-12-25).
  const shownPeriod = useRef<string | null>(null);
  const listRef = useRef<SectionListInstance>(null);
  useScrollTopOnLeave(listRef);
  const plans = useFinancePlans(userId);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const loadPeriod = useCallback(async () => {
    const version = ++periodRequestVersion.current;
    const dates = budgetPeriodAt(selectedPeriod, periodOffset);
    const key = `${userId}:${selectedPeriod}:${dates.start}`;
    if (shownPeriod.current !== key) {
      shownPeriod.current = null;
      setPeriodState('loading');
      setBudget(null);
      setPeriodExpenses([]);
      setPreviousExpenses(null);
    }
    if (!userId) { setPeriodState('error'); return; }
    try {
      // Both reads start together, so the cards wait for one round trip instead of two.
      const budgetRequest = supabase.from('budgets')
        .select('id,amount,period_type,period_start')
        .eq('user_id', userId)
        .eq('period_type', selectedPeriod)
        .eq('period_start', dates.start)
        .maybeSingle().then((result) => result);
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
      const budgetResult = await budgetRequest;
      if (version !== periodRequestVersion.current) return;
      if (budgetResult.error) throw budgetResult.error;
      shownPeriod.current = key;
      setBudget(budgetResult.data as BudgetRecord | null);
      setPeriodExpenses(loaded);
      setPeriodState('ready');
    } catch {
      if (version === periodRequestVersion.current) { shownPeriod.current = null; setBudget(null); setPeriodExpenses([]); setPeriodState('error'); }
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
    else setState((current) => current === 'ready' ? current : 'loading');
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
  // One plain group: each row carries its own short date, so no day headers on the home.
  const previewSections = preview.length ? [{ key: 'recent', data: preview }] : [];
  const openExpense = (expense: ExpenseRecord) => router.push({ pathname: '/expense-detail', params: { id: expense.id, budgetPeriod: selectedPeriod } });
  const dates = budgetPeriodAt(selectedPeriod, periodOffset);
  const monthly = selectedPeriod === 'monthly';
  const label = periodLabel(selectedPeriod, dates.start, dates.end, language);
  const atLimit = periodOffset <= -MAX_PERIODS_BACK[selectedPeriod];
  const step = (by: number) => setBack({ period: selectedPeriod, offset: clampPeriodOffset(selectedPeriod, periodOffset + by) });
  const summary = calculateBudgetSummary(budget?.amount ?? null, periodExpenses, dates.start, dates.end);
  const pace = periodPace(summary, periodDays(dates.start, dates.end), past);
  const compareWhen = t(past ? (monthly ? 'wallet.whenPrevMonthly' : 'wallet.whenPrevWeekly') : (monthly ? 'wallet.whenSameDaysMonthly' : 'wallet.whenSameDaysWeekly'));
  // The cards behind the overview, named in its swipe hint (always shown, owner decision 2026-12-06).
  const behind = periodState !== 'error' ? [t('wallet.tabCategories')] : [];
  const openBudget = () => router.push({ pathname: '/set-budget', params: { period: selectedPeriod } });
  const addExpense = () => router.push({ pathname: '/add-expense', params: { budgetPeriod: selectedPeriod } });

  return <><SectionList
    ref={listRef}
    style={{ backgroundColor: tokens.screenBackground }}
    contentContainerStyle={styles.content}
    sections={previewSections}
    keyExtractor={(expense) => expense.id}
    stickySectionHeadersEnabled={false}
    renderItem={({ item, index, section }) => <ExpenseHistoryRow testID="recent-expense" shortDate expense={item} first={index === 0} last={index === section.data.length - 1} onPress={() => openExpense(item)} />}
    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { void loadWallet('refresh'); void loadPeriod(); }} tintColor={tokens.brandCyan} colors={[tokens.brandCyan]} accessibilityLabel={t('wallet.refreshing')} />}
    ListHeaderComponent={<View style={styles.header}>
      {/* 1. Brand band with the page title, the same as Studies and Wellbeing, so every page's deck starts at the same height. */}
      <BrandBand poof="finance" streak><Text accessibilityRole="header" style={[styles.title, { color: colors.white }]}>{t('tab.wallet')}</Text></BrandBand>

      {/* 2. Insight deck (same stacked, swipeable deck as Home): overview first, then by category, then
          needs attention only when there is something to act on. */}
      <FinanceDeck cards={[
        { key: 'overview', name: t('wallet.deckOverview'), surface: 'hero', render: (front, goTo) => <FinanceOverviewCard embedded play={front} past={past} period={selectedPeriod} summary={summary} pace={pace} state={periodState}
          memoryKey={`wallet-overview:${userId}:${selectedPeriod}:${periodOffset}`} onRetry={() => { void loadPeriod(); }} onSetBudget={openBudget}
          periodControls={<FinancePeriodPill period={selectedPeriod} label={label} past={past} atLimit={atLimit} onStep={step} onNow={() => step(-periodOffset)}
            onPeriod={(choice) => router.setParams({ budgetPeriod: choice })} />}
          hint={behind.length ? <DeckSwipeHint testID="finance-deck-hint" play={front} label={t('wallet.deckHint', { names: behind.join(' · ') })} onPress={() => goTo(1)} /> : null} /> },
        // While the period reloads (for example on returning to Wallet), the category card stays in the deck with
        // a loading state, so the deck keeps its place instead of collapsing and rebuilding.
        ...(periodState !== 'error' ? [{ key: 'categories', name: t('wallet.deckCategories'), tab: t('wallet.tabCategories'), surface: 'shade' as const, shade: CARD_SHADES.navy, render: () => periodState === 'ready'
          ? <SpendingBreakdownCard embedded past={past} period={selectedPeriod} spentCents={summary.spentCents}
            categories={categoryChanges(summary.categories, previousExpenses)} previousCents={previousTotalCents(previousExpenses)} compareWhen={compareWhen} hasOlderExpenses={hasExpenses} hasBudget={!!budget} onAddExpense={addExpense} />
          : <View testID="breakdown-loading" style={styles.deckLoading}><ActivityIndicator color={colors.white} accessibilityLabel={t('budget.summaryLoading')} /></View> }] : []),
      ]} />
      {/* 3. Compact shortcuts. Renewals and money owed show as badges here (the Needs attention card was removed 2026-12-22). */}
      <FinanceQuickActions plans={plans} onAddExpense={addExpense}
        onScan={() => router.push({ pathname: '/scan-receipt', params: { budgetPeriod: selectedPeriod } })}
        onSplitBills={() => router.push('/split-bills')} onSubscriptions={() => router.push('/subscriptions')} />

      {/* 4. Recent expenses: the three newest; the rest, the day totals and the all-time total are in the sheet. */}
      <View style={styles.recentHeader}><Text accessibilityRole="header" style={[styles.sectionTitle, { color: tokens.screenText }]}>{t('wallet.recent')}</Text></View>
    </View>}
    ListFooterComponent={hasExpenses ? <Pressable testID="view-all-expenses" accessibilityRole="button"
      accessibilityLabel={t('wallet.seeAll', { count: expenses.length })} accessibilityHint={t('wallet.viewAllHint')} onPress={() => setHistoryOpen(true)}
      style={({ pressed }) => [styles.seeAll, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }, pressed && styles.pressed]}>
      <Text style={[styles.seeAllText, { color: tokens.pageAccent }]}>{t('wallet.seeAll', { count: expenses.length })}</Text>
      <Ionicons name="chevron-forward" size={16} color={tokens.pageAccent} />
    </Pressable> : undefined}
    ListEmptyComponent={state === 'ready'
      ? <View testID="wallet-empty" style={[styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
          <View style={[styles.emptyIcon, { backgroundColor: tokens.cardElevated }]}><Ionicons name="receipt-outline" size={24} color={tokens.brandCyan} /></View>
          <Text style={[styles.cardTitle, { color: tokens.cardText }]}>{t('wallet.emptyTitle')}</Text>
          <Text style={[styles.description, { color: tokens.cardMutedText }]}>{t('wallet.emptyBody')}</Text>
          <Pressable testID="wallet-empty-add" accessibilityRole="button" onPress={addExpense} style={({ pressed }) => [buttonStyle('primary', tokens), styles.emptyAdd, pressed && styles.pressed]}>
            <Ionicons name="add" size={18} color={buttonColors('primary', tokens).text} />
            <Text style={[styles.cardTitle, { color: buttonColors('primary', tokens).text }]}>{t('wallet.addFirst')}</Text>
          </Pressable>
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
  // The same heading row as Studies' Priority tasks (44 pt tall, 32 pt under the icons; owner, 2026-12-22).
  recentHeader: { minHeight: 44, justifyContent: 'center', marginTop: spacing.space5 },
  // One full-width button under the three rows, so the way to the rest of the history is obvious.
  seeAll: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.space1, borderWidth: 1, borderRadius: radius.radiusLg, marginTop: spacing.space3 },
  seeAllText: { ...typography.body, fontWeight: '700' }, pressed: { opacity: 0.7 },
  sectionTitle: { ...typography.sectionTitle },
  emptyIcon: { width: 48, height: 48, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center' },
  emptyAdd: { flexDirection: 'row', alignItems: 'center', gap: spacing.space1, marginTop: spacing.space2, paddingHorizontal: spacing.space5 },
  deckLoading: { minHeight: 160, alignItems: 'center', justifyContent: 'center' },
  card: { alignItems: 'flex-start', borderWidth: 1, borderRadius: radius.radiusLg, padding: spacing.space5, gap: spacing.space2 },
  cardTitle: { ...typography.body, fontWeight: '700' }, description: { ...typography.body, lineHeight: 22 },
  retry: { minHeight: 44, justifyContent: 'center' }, retryText: { ...typography.body, fontWeight: '600' },
});
