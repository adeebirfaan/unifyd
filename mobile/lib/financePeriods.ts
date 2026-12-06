import type { BudgetPeriodType } from '@/lib/budgetPeriod';
import type { ExpenseCategory } from '@/lib/expenseForm';

/**
 * Finance history rules (2026-12-06): stepping Finance back to an earlier week or month, its compact label, and the
 * All expenses search. Pure and dependency-free (types only), so Node tests can import it.
 */

/** How far back the period arrows go: two years of months, one year of weeks. */
export const MAX_PERIODS_BACK: Record<BudgetPeriodType, number> = { monthly: 24, weekly: 52 };

const iso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/**
 * The week (Monday–Sunday) or calendar month `offset` periods from the current one (0 = current, -1 = the one before).
 * Local calendar dates at noon, never UTC, exactly as `currentBudgetPeriod`.
 */
export function budgetPeriodAt(type: BudgetPeriodType, offset: number, today = new Date()): { start: string; end: string } {
  if (type === 'monthly') {
    const start = new Date(today.getFullYear(), today.getMonth() + offset, 1, 12);
    return { start: iso(start), end: iso(new Date(start.getFullYear(), start.getMonth() + 1, 0, 12)) };
  }
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7) + 7 * offset, 12);
  return { start: iso(start), end: iso(new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6, 12)) };
}

/**
 * The window the Categories card compares with (2026-12-06). For the current period: the same number of days at the
 * start of the period before (day 1–12 of last month on the 12th), so a part-month is never set against a whole one.
 * For an earlier period: the whole period before it. `elapsedDays` counts today.
 */
export function comparisonWindow(type: BudgetPeriodType, offset: number, elapsedDays: number, today = new Date()): { start: string; end: string } {
  const previous = budgetPeriodAt(type, offset - 1, today);
  if (offset < 0) return previous;
  const [y, m, d] = previous.start.split('-').map(Number);
  const end = new Date(y, m - 1, d + Math.max(1, elapsedDays) - 1, 12);
  const endIso = iso(end);
  return { start: previous.start, end: endIso > previous.end ? previous.end : endIso };
}

/** Keeps an offset inside [-MAX_PERIODS_BACK, 0]: Finance never steps into the future. */
export function clampPeriodOffset(type: BudgetPeriodType, offset: number): number {
  return Math.max(-MAX_PERIODS_BACK[type], Math.min(0, Math.trunc(offset)));
}

const utc = (isoDate: string) => new Date(`${isoDate}T00:00:00Z`);

/**
 * A short label for the period row: "December 2026" for a month; "1 – 7 Dec 2026" for a week, "29 Dec 2026 – 4 Jan 2027"
 * across a year, "24 Nov – 30 Nov 2026" across a month. Malay uses ms-MY month names.
 */
export function periodLabel(type: BudgetPeriodType, start: string, end: string, language: 'en' | 'ms'): string {
  const locale = language === 'ms' ? 'ms-MY' : 'en-MY';
  if (type === 'monthly') return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(utc(start));
  const [a, b] = [utc(start), utc(end)];
  const day = (date: Date) => String(date.getUTCDate());
  const month = (date: Date) => new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' }).format(date);
  if (a.getUTCFullYear() !== b.getUTCFullYear()) return `${day(a)} ${month(a)} ${a.getUTCFullYear()} – ${day(b)} ${month(b)} ${b.getUTCFullYear()}`;
  if (a.getUTCMonth() !== b.getUTCMonth()) return `${day(a)} ${month(a)} – ${day(b)} ${month(b)} ${b.getUTCFullYear()}`;
  return `${day(a)} – ${day(b)} ${month(b)} ${b.getUTCFullYear()}`;
}

/**
 * All expenses search and category filter together: a row stays when it is in the chosen category (or any) and every
 * word of the query appears in its title or notes, ignoring case and accents. An empty query keeps every row.
 */
export function filterExpenses<T extends { title: string; notes?: string | null; category: ExpenseCategory }>(
  expenses: readonly T[], category: ExpenseCategory | null, query: string,
): T[] {
  const fold = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const words = fold(query).split(/\s+/).filter(Boolean);
  return expenses.filter((expense) => {
    if (category && expense.category !== category) return false;
    if (!words.length) return true;
    const text = fold(`${expense.title} ${expense.notes ?? ''}`);
    return words.every((word) => text.includes(word));
  });
}
