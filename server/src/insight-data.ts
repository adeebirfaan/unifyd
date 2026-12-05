import { createClient } from '@supabase/supabase-js';

import { addDays, buildInsightFacts, currentMonth, currentWeek, startOfLocalDay, wellnessWindow } from './insight-facts.js';
import type { ExpenseRow, FocusRow, InsightFacts, MoodRow, TaskRow } from './insight-facts.js';

const PAGE_SIZE = 1000;

type Page<T> = (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>;

async function readAll<T>(page: Page<T>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error) throw new Error('A dashboard query failed.');
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE_SIZE) return rows;
  }
}

/**
 * Loads the caller's own records with a client that carries their access token,
 * so Supabase Row Level Security still limits every query to that student.
 */
export async function loadInsightFacts(url: string, publishableKey: string, token: string, timeZone: string, now: Date): Promise<{ userId: string; facts: InsightFacts }> {
  const client = createClient(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: auth, error: authError } = await client.auth.getUser(token);
  const userId = auth.user?.id;
  if (authError || !userId) throw new Error('The caller could not be verified.');

  const month = currentMonth(now, timeZone);
  const week = currentWeek(now, timeZone);
  const window = wellnessWindow(now, timeZone);
  // One expense query covers both this month and this week (a week can start in the previous month).
  const expensesFrom = week.start < month.start ? week.start : month.start;
  const expensesTo = week.end > month.end ? week.end : month.end;
  const [budgets, expenses, tasks, moods, focusSessions] = await Promise.all([
    client.from('budgets').select('period_type,period_start,amount').eq('user_id', userId)
      .or(`and(period_type.eq.monthly,period_start.eq.${month.start}),and(period_type.eq.weekly,period_start.eq.${week.start})`),
    readAll<ExpenseRow>((from, to) => client.from('expenses').select('amount,category,expense_date')
      .eq('user_id', userId).gte('expense_date', expensesFrom).lte('expense_date', expensesTo).order('id').range(from, to)),
    readAll<TaskRow>((from, to) => client.from('tasks').select('title,subject,deadline,status,completed_at')
      .eq('user_id', userId).order('id').range(from, to)),
    readAll<MoodRow>((from, to) => client.from('mood_entries').select('mood_level,stress_level,recorded_at')
      .eq('user_id', userId).gte('recorded_at', window.previousStart.toISOString()).lt('recorded_at', window.endExclusive.toISOString())
      .order('id').range(from, to)),
    readAll<FocusRow>((from, to) => client.from('focus_sessions').select('focus_seconds,status,ended_at')
      .eq('user_id', userId).gte('ended_at', startOfLocalDay(week.start, timeZone).toISOString())
      .lt('ended_at', startOfLocalDay(addDays(week.end, 1), timeZone).toISOString()).order('id').range(from, to)),
  ]);
  if (budgets.error) throw new Error('A dashboard query failed.');
  const budgetRows = (budgets.data ?? []) as { period_type: string; period_start: string; amount: number | string }[];
  const budgetFor = (type: string, start: string) => budgetRows.find((row) => row.period_type === type && row.period_start === start)?.amount ?? null;

  return {
    userId,
    facts: buildInsightFacts({
      expenses, tasks, moods, focusSessions, now, timeZone,
      monthlyBudget: budgetFor('monthly', month.start),
      weeklyBudget: budgetFor('weekly', week.start),
    }),
  };
}
