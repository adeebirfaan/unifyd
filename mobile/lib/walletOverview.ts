import type { CategorySpending } from '@/lib/budgetSummary';

/**
 * Presentation view-model for the Wallet home. It only composes values that the existing
 * calculations (`calculateBudgetSummary`, subscriptions, split bills) already produce; it never
 * changes a total, invents a category, or mixes split-bill amounts into spending.
 */
export type BudgetStatus = 'noBudget' | 'healthy' | 'near' | 'over';
/** At or above this share of the budget, the overview and attention items say so. */
export const NEAR_BUDGET_PERCENT = 80;
export const TOP_CATEGORY_LIMIT = 3;
export const ATTENTION_LIMIT = 3; // every kind that can need action at once: the budget, renewals, money owed (2026-12-06)
export const RENEWAL_ATTENTION_DAYS = 7;

type BudgetFigures = { budgetCents: number | null; spentCents: number; balanceCents: number | null; percentageUsed: number | null };

export function budgetStatus(summary: BudgetFigures): BudgetStatus {
  if (summary.budgetCents === null || summary.percentageUsed === null || summary.balanceCents === null) return 'noBudget';
  if (summary.balanceCents < 0) return 'over';
  return summary.percentageUsed >= NEAR_BUDGET_PERCENT ? 'near' : 'healthy';
}

/** Share of the budget used, clamped to 0–1 for drawing the ring. The text still shows the real percentage. */
export function usageFraction(summary: BudgetFigures): number | null {
  return summary.percentageUsed === null ? null : Math.max(0, Math.min(1, summary.percentageUsed / 100));
}

/** The largest categories first (ties keep the fixed category order), plus how much the rest adds up to. */
export function topCategories(categories: readonly CategorySpending[], limit = TOP_CATEGORY_LIMIT) {
  const sorted = [...categories].filter((entry) => entry.cents > 0).sort((a, b) => b.cents - a.cents);
  const rest = sorted.slice(limit);
  return { top: sorted.slice(0, limit), restCount: rest.length, restCents: rest.reduce((sum, entry) => sum + entry.cents, 0) };
}

export type AttentionItem =
  | { kind: 'overBudget'; overCents: number }
  | { kind: 'nearBudget'; percent: number }
  | { kind: 'renewals'; count: number; nextName: string; nextDays: number }
  | { kind: 'owed'; cents: number };

/**
 * Up to three actionable, factual items, highest priority first: over budget, close to budget,
 * renewals due within 7 days (including dates that have passed), then money still owed in split bills.
 * Returns nothing when there is nothing to act on, so the card can be left out.
 */
export function attentionItems(input: {
  summary: BudgetFigures;
  /** Active renewals due within 7 days (including passed dates), nearest first, as `upcomingRenewals` returns them. */
  renewals: readonly { name: string; days: number }[] | null;
  owedCents: number | null;
}): AttentionItem[] {
  const items: AttentionItem[] = [];
  const status = budgetStatus(input.summary);
  if (status === 'over') items.push({ kind: 'overBudget', overCents: -(input.summary.balanceCents ?? 0) });
  if (status === 'near') items.push({ kind: 'nearBudget', percent: input.summary.percentageUsed ?? 0 });
  const next = input.renewals?.[0];
  if (next) items.push({ kind: 'renewals', count: input.renewals!.length, nextName: next.name, nextDays: next.days });
  if (input.owedCents !== null && input.owedCents > 0) items.push({ kind: 'owed', cents: input.owedCents });
  return items.slice(0, ATTENTION_LIMIT);
}

/** Donut segments as start/length fractions of the full circle, in drawing order. */
export function donutSegments(categories: readonly CategorySpending[]): { category: CategorySpending['category']; start: number; length: number }[] {
  const total = categories.reduce((sum, entry) => sum + Math.max(0, entry.cents), 0);
  if (!total) return [];
  let start = 0;
  return [...categories].filter((entry) => entry.cents > 0).sort((a, b) => b.cents - a.cents).map((entry) => {
    const length = entry.cents / total;
    const segment = { category: entry.category, start, length };
    start += length;
    return segment;
  });
}

/** Days in a period, both ends included (local calendar dates as `YYYY-MM-DD`). */
export function periodDays(start: string, end: string): number {
  const ordinal = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000); };
  return ordinal(end) - ordinal(start) + 1;
}

export type PeriodPace = {
  totalDays: number;
  /** Days counted so far, today included (from `calculateBudgetSummary`). */
  elapsedDays: number;
  /** Days still to spend in, today included; 0 for an earlier period. */
  daysLeft: number;
  /** Share of the period gone by the end of today, 0–1 (1 for an earlier period). */
  timeFraction: number;
  /** What is left divided evenly over the days left (whole cents, rounded down); null without a budget, when over, or in the past. */
  perDayLeftCents: number | null;
};

/**
 * The Finance overview's pace (2026-12-06): how much of the period has gone against how much budget is used, and the
 * amount left per remaining day. Plain arithmetic on figures already shown; it never projects future spending.
 */
export function periodPace(summary: { budgetCents: number | null; balanceCents: number | null; elapsedDays: number }, totalDays: number, past: boolean): PeriodPace {
  const elapsedDays = past ? totalDays : Math.max(1, Math.min(totalDays, summary.elapsedDays));
  const daysLeft = past ? 0 : totalDays - elapsedDays + 1;
  const balance = summary.balanceCents;
  return {
    totalDays, elapsedDays, daysLeft,
    timeFraction: past ? 1 : elapsedDays / totalDays,
    perDayLeftCents: summary.budgetCents !== null && balance !== null && balance > 0 && daysLeft > 0 ? Math.floor(balance / daysLeft) : null,
  };
}

export type CategoryChange = CategorySpending & { changeCents: number | null };

/**
 * Every category with spending, largest first (ties keep the category order), each with its change against the
 * comparison window. `previous` null (not loaded) leaves every change null.
 */
export function categoryChanges(categories: readonly CategorySpending[], previous: readonly { amount: number | string; category: string }[] | null): CategoryChange[] {
  const before = new Map<string, number>();
  for (const expense of previous ?? []) before.set(expense.category, (before.get(expense.category) ?? 0) + Math.round(Number(expense.amount) * 100));
  return categories
    .map((entry, order) => ({ entry, order }))
    .sort((a, b) => b.entry.cents - a.entry.cents || a.order - b.order)
    .map(({ entry }) => ({ ...entry, changeCents: previous ? entry.cents - (before.get(entry.category) ?? 0) : null }));
}

/** Total spent in the comparison window, in cents, or null when it was not loaded. */
export function previousTotalCents(previous: readonly { amount: number | string }[] | null): number | null {
  return previous ? previous.reduce((sum, expense) => sum + Math.round(Number(expense.amount) * 100), 0) : null;
}

export type CalmItem = { kind: 'budgetOk'; percent: number } | { kind: 'noBudget' } | { kind: 'noRenewals' } | { kind: 'nothingOwed' };

/**
 * The checks that need nothing (2026-12-06): shown under the attention items so the card reads as a full status
 * (budget, renewals, split bills). A check whose source failed to load (null) is left out, never shown as calm.
 */
export function calmItems(input: { summary: BudgetFigures; renewals: readonly unknown[] | null; owedCents: number | null }): CalmItem[] {
  const items: CalmItem[] = [];
  const status = budgetStatus(input.summary);
  if (status === 'healthy') items.push({ kind: 'budgetOk', percent: input.summary.percentageUsed ?? 0 });
  if (status === 'noBudget') items.push({ kind: 'noBudget' });
  if (input.renewals !== null && input.renewals.length === 0) items.push({ kind: 'noRenewals' });
  if (input.owedCents !== null && input.owedCents <= 0) items.push({ kind: 'nothingOwed' });
  return items;
}
