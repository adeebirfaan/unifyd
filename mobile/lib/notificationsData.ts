import AsyncStorage from '@react-native-async-storage/async-storage';

import { dashboardMonth, dashboardWeek } from '@/lib/dashboardFacts';
import { buildNotifications, parseSeen } from '@/lib/notifications';
import type { NotificationBudget, NotificationItem, NotificationTask } from '@/lib/notifications';
import { supabase } from '@/lib/supabase';
import { amountCents, attentionSubscriptions } from '@/lib/subscriptions';
import type { SubscriptionRecord } from '@/lib/subscriptions';
import { localDateKey, startOfLocalDay } from '@/lib/wellbeing';

const PAGE_SIZE = 500;
// Which inbox items the student has already seen: a device preference per student (no table).
const seenKey = (userId: string) => `unifyd:notifications-seen:${userId}`;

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

type AttentionRow = Pick<SubscriptionRecord, 'id' | 'name' | 'next_billing_date' | 'reminder_days_before' | 'is_active'>;
type BudgetRow = { amount: number | string; period_type: string; period_start: string };
type ExpenseRow = { amount: number | string; expense_date: string };

/** Builds the inbox from the signed-in student's own rows (RLS is the boundary; every query also filters by user). */
export async function loadNotifications(userId: string, now = new Date()): Promise<NotificationItem[]> {
  const today = localDateKey(now);
  const month = dashboardMonth(now);
  const week = dashboardWeek(now);
  const from = week.start < month.start ? week.start : month.start;
  const to = week.end > month.end ? week.end : month.end;
  const [tasks, subscriptions, budgets, expenses, todays] = await Promise.all([
    readAll<NotificationTask>((start, end) => supabase.from('tasks').select('id,title,deadline,status')
      .eq('user_id', userId).in('status', ['pending', 'ongoing']).not('deadline', 'is', null).order('id').range(start, end)),
    readAll<AttentionRow>((start, end) => supabase.from('subscriptions').select('id,name,next_billing_date,reminder_days_before,is_active')
      .eq('user_id', userId).eq('is_active', true).order('id').range(start, end)),
    supabase.from('budgets').select('amount,period_type,period_start').eq('user_id', userId).in('period_start', [month.start, week.start]),
    readAll<ExpenseRow>((start, end) => supabase.from('expenses').select('amount,expense_date')
      .eq('user_id', userId).gte('expense_date', from).lte('expense_date', to).order('id').range(start, end)),
    supabase.from('mood_entries').select('id').eq('user_id', userId).gte('recorded_at', startOfLocalDay(now).toISOString()).limit(1),
  ]);
  if (budgets.error) throw budgets.error;

  const spent = (start: string, end: string) => expenses.reduce((sum, row) =>
    row.expense_date >= start && row.expense_date <= end ? sum + (amountCents(row.amount) ?? 0) : sum, 0);
  const budgetCents = (type: string, start: string) => {
    const row = ((budgets.data ?? []) as BudgetRow[]).find((budget) => budget.period_type === type && budget.period_start === start);
    return row ? amountCents(row.amount) : null;
  };
  const periodBudgets: NotificationBudget[] = [
    { period: 'monthly', start: month.start, budgetCents: budgetCents('monthly', month.start), spentCents: spent(month.start, month.end) },
    { period: 'weekly', start: week.start, budgetCents: budgetCents('weekly', week.start), spentCents: spent(week.start, week.end) },
  ];

  return buildNotifications({
    now, today, tasks, budgets: periodBudgets,
    subscriptions: attentionSubscriptions(subscriptions, today).map(({ subscription, status }) => ({ id: subscription.id, name: subscription.name, date: subscription.next_billing_date, status })),
    // A failed check-in read hides the invite rather than nagging.
    checkedInToday: todays.error ? null : (todays.data ?? []).length > 0,
  });
}

export async function readSeenNotifications(userId: string): Promise<Set<string>> {
  try {
    return parseSeen(await AsyncStorage.getItem(seenKey(userId)));
  } catch {
    return new Set();
  }
}

export async function saveSeenNotifications(userId: string, ids: readonly string[]): Promise<void> {
  try {
    await AsyncStorage.setItem(seenKey(userId), JSON.stringify(ids));
  } catch {
    // Not remembering what was seen only means the dot may show again; never block the inbox.
  }
}
