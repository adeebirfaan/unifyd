import { buildDashboardFacts, dashboardMonth, dashboardWeek, dashboardWellnessWindow } from '@/lib/dashboardFacts';
import type { DashboardExpense, DashboardFacts, DashboardFocusRound, DashboardMood, DashboardTask } from '@/lib/dashboardFacts';
import { earlyRead } from '@/lib/earlyRead';
import { buildHomeCards } from '@/lib/homeCards';
import type { HomeCards } from '@/lib/homeCards';
import { supabase } from '@/lib/supabase';

const PAGE_SIZE = 500;

type Page<T> = (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>;

async function readAll<T>(page: Page<T>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE_SIZE) return rows;
  }
}

/** Reads only the signed-in student's rows needed for Home; RLS remains the boundary. */
export async function loadDashboardFacts(userId: string, now = new Date()): Promise<DashboardFacts> {
  return (await loadHomeDashboard(userId, now)).facts;
}

/** Home's facts plus the Home-only card figures (2026-12-08), from one set of queries. */
export async function loadHomeDashboard(userId: string, now = new Date()): Promise<{ facts: DashboardFacts; cards: HomeCards }> {
  const month = dashboardMonth(now);
  const week = dashboardWeek(now);
  const window = dashboardWellnessWindow(now);
  // One expense query covers both this month and this week (a week can start in the previous month).
  const expensesFrom = week.start < month.start ? week.start : month.start;
  const expensesTo = week.end > month.end ? week.end : month.end;
  const [monthly, weekly, expenses, tasks, moods, focusSessions] = await Promise.all([
    supabase.from('budgets').select('amount').eq('user_id', userId).eq('period_type', 'monthly').eq('period_start', month.start).maybeSingle(),
    supabase.from('budgets').select('amount').eq('user_id', userId).eq('period_type', 'weekly').eq('period_start', week.start).maybeSingle(),
    readAll<DashboardExpense>((from, to) => supabase.from('expenses').select('amount,category,expense_date')
      .eq('user_id', userId).gte('expense_date', expensesFrom).lte('expense_date', expensesTo).order('id').range(from, to)),
    readAll<DashboardTask>((from, to) => supabase.from('tasks').select('title,subject,deadline,status,completed_at')
      .eq('user_id', userId).order('id').range(from, to)),
    readAll<DashboardMood>((from, to) => supabase.from('mood_entries').select('mood_level,stress_level,recorded_at')
      .eq('user_id', userId).gte('recorded_at', window.previousStart.toISOString()).lt('recorded_at', window.endExclusive.toISOString())
      .order('id').range(from, to)),
    readFocus(userId, week),
  ]);
  if (monthly.error) throw monthly.error;
  const amount = (result: { data: unknown }) => (result.data as { amount: number | string } | null)?.amount ?? null;
  const monthlyBudget = amount(monthly);
  const facts = buildDashboardFacts({
    expenses, tasks, moods, focusSessions, now, monthlyBudget,
    // A missing weekly budget or Focus table never blocks Home: those facts just stay empty.
    weeklyBudget: weekly.error ? null : amount(weekly),
  });
  return { facts, cards: buildHomeCards({ expenses, tasks, moods, monthlyBudget, now }) };
}

/** Home's first load, started at sign-in (see `earlyRead`). */
export const homeDashboard = earlyRead((userId: string) => loadHomeDashboard(userId));

async function readFocus(userId: string, week: { start: string; end: string }): Promise<DashboardFocusRound[]> {
  const [year, month, day] = week.start.split('-').map(Number);
  const from = new Date(year, month - 1, day);
  const to = new Date(year, month - 1, day + 7);
  try {
    return await readAll<DashboardFocusRound>((start, end) => supabase.from('focus_sessions').select('focus_seconds,status,ended_at')
      .eq('user_id', userId).gte('ended_at', from.toISOString()).lt('ended_at', to.toISOString()).order('id').range(start, end));
  } catch {
    return [];
  }
}
