import type { DashboardExpense, DashboardMood, DashboardTask } from '@/lib/dashboardFacts';
import type { ExpenseCategory } from '@/lib/expenseForm';

/**
 * Home deck revamp (2026-12-08, owner request: show what a student wants to know at a glance). Extra figures for the
 * Home cards only, from the same rows `loadDashboardFacts` already reads, so no new query and no change to
 * `DashboardFacts` (whose rules must match the server). Plain arithmetic; nothing is projected or scored.
 */
export const UP_NEXT_LIMIT = 2;
export const MOOD_DAYS = 7;

const CATEGORIES: readonly ExpenseCategory[] = ['food', 'transport', 'academic_materials', 'personal', 'other'];
const DONE = 'completed';

export type HomeCards = {
  finance: {
    /** Every category with spending this month, largest first (ties in category order), in whole cents. */
    categories: { category: ExpenseCategory; cents: number }[];
    /** Spent with today's local date. */
    todayCents: number;
    /** Days left in the month, today included. */
    daysLeft: number;
    /** What is left of the monthly budget spread over the days left (rounded down); null without a budget or when over. */
    perDayLeftCents: number | null;
  };
  studies: {
    /** Tasks with a deadline in this Monday–Sunday week (any status), and how many are completed. */
    weekDue: number;
    weekDone: number;
    /** Open tasks due later today (not yet overdue). */
    dueToday: number;
    /** The nearest open tasks still ahead, soonest first. */
    upNext: { title: string; subject: string; deadline: string }[];
  };
  wellbeing: {
    /** The last seven local days, oldest first: the day's average mood, or null with no check-in. */
    days: { date: string; mood: number | null }[];
    daysCheckedIn: number;
    checkedInToday: boolean;
  };
};

const pad = (value: number) => String(value).padStart(2, '0');
const isoDate = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
const isOpen = (task: DashboardTask) => task.status !== DONE;

export function buildHomeCards(input: {
  expenses: readonly DashboardExpense[];
  monthlyBudget: number | string | null;
  tasks: readonly DashboardTask[];
  moods: readonly DashboardMood[];
  now?: Date;
}): HomeCards {
  const now = input.now ?? new Date();
  const today = isoDate(now);
  const monthStart = isoDate(new Date(now.getFullYear(), now.getMonth(), 1));
  const monthEnd = isoDate(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysLeft = daysInMonth - now.getDate() + 1;

  // Money: the same month and the same category filter as `buildDashboardFacts`.
  const byCategory = new Map<ExpenseCategory, number>();
  let spentCents = 0;
  let todayCents = 0;
  for (const expense of input.expenses) {
    const category = CATEGORIES.find((value) => value === expense.category);
    if (!category || expense.expense_date < monthStart || expense.expense_date > monthEnd) continue;
    const cents = Math.round(Number(expense.amount) * 100);
    byCategory.set(category, (byCategory.get(category) ?? 0) + cents);
    spentCents += cents;
    if (expense.expense_date === today) todayCents += cents;
  }
  const categories = CATEGORIES.map((category) => ({ category, cents: byCategory.get(category) ?? 0 }))
    .filter((entry) => entry.cents > 0)
    .sort((a, b) => b.cents - a.cents || CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category));
  const budgetCents = input.monthlyBudget === null ? null : Math.round(Number(input.monthlyBudget) * 100);
  const leftCents = budgetCents === null ? null : budgetCents - spentCents;

  // Studies: this Monday–Sunday week, as the Studies deck's `weekTasks`.
  const monday = addDays(now, -((now.getDay() + 6) % 7));
  const weekFrom = monday.getTime();
  const weekTo = addDays(monday, 7).getTime();
  const endOfToday = addDays(now, 1).getTime();
  const nowMs = now.getTime();
  let weekDue = 0;
  let weekDone = 0;
  let dueToday = 0;
  for (const task of input.tasks) {
    const time = Date.parse(task.deadline);
    if (Number.isNaN(time)) continue;
    if (time >= weekFrom && time < weekTo) {
      weekDue += 1;
      if (!isOpen(task)) weekDone += 1;
    }
    if (isOpen(task) && time >= nowMs && time < endOfToday) dueToday += 1;
  }
  const upNext = input.tasks
    .filter((task) => isOpen(task) && Date.parse(task.deadline) >= nowMs)
    .sort((a, b) => Date.parse(a.deadline) - Date.parse(b.deadline))
    .slice(0, UP_NEXT_LIMIT)
    .map(({ title, subject, deadline }) => ({ title, subject, deadline }));

  // Wellbeing: one entry per local day for the last seven days, today last.
  const moodsByDay = new Map<string, number[]>();
  for (const mood of input.moods) {
    const at = new Date(mood.recorded_at);
    if (Number.isNaN(at.getTime())) continue;
    const day = isoDate(at);
    moodsByDay.set(day, [...(moodsByDay.get(day) ?? []), mood.mood_level]);
  }
  const days = Array.from({ length: MOOD_DAYS }, (_, index) => {
    const date = isoDate(addDays(now, index - (MOOD_DAYS - 1)));
    const levels = moodsByDay.get(date);
    return { date, mood: levels?.length ? levels.reduce((sum, value) => sum + value, 0) / levels.length : null };
  });

  return {
    finance: {
      categories, todayCents, daysLeft,
      perDayLeftCents: leftCents !== null && leftCents > 0 ? Math.floor(leftCents / daysLeft) : null,
    },
    studies: { weekDue, weekDone, dueToday, upNext },
    wellbeing: {
      days,
      daysCheckedIn: days.filter((day) => day.mood !== null).length,
      checkedInToday: days[days.length - 1].mood !== null,
    },
  };
}
