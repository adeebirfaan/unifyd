import type { TranslationKey } from '@/constants/i18n';
import type { DashboardFacts } from '@/lib/dashboardFacts';

/**
 * Poof's heads-up (owner decision 2026-12-08): one gentle line, on the device only, that puts two true facts from
 * Studies, Finance and Wellbeing side by side. It describes the week, never the student: it makes no claim about
 * feelings or causes, gives no advice beyond one small step, and never scores or diagnoses. No AI is involved, so
 * every nudge can be traced to the rule that produced it. At most one shows at a time and Not now hides it for the day.
 */

/** A busy week: this many tasks due within the next 7 days (or any overdue task). */
export const NUDGE_BUSY_DUE_SOON = 3;
/** The month's budget counts as nearly used up from this percentage. */
export const NUDGE_BUDGET_NEAR_PERCENT = 80;
/** The 7-day average stress that counts as high (1 to 5), with at least this many check-ins behind it. */
export const NUDGE_HIGH_STRESS = 4;
export const NUDGE_MIN_CHECK_INS = 2;

export type NudgeKind = 'busyStress' | 'busyDue' | 'overdueOne' | 'overdueMany'
  | 'budgetOver' | 'budgetOverWeek' | 'budgetNear' | 'budgetNearWeek';
export type NudgeAction = 'planner' | 'breathing' | 'wallet';
export type Nudge = {
  kind: NudgeKind;
  title: TranslationKey;
  body: TranslationKey;
  params: Record<string, number>;
  action: NudgeAction;
  actionLabel: TranslationKey;
};

const NUDGES = {
  busyStress: { title: 'nudge.busyStress.title', body: 'nudge.busyStress.body', action: 'breathing', actionLabel: 'nudge.breathe' },
  busyDue: { title: 'nudge.busyDue.title', body: 'nudge.busyDue.body', action: 'planner', actionLabel: 'nudge.openStudies' },
  overdueOne: { title: 'nudge.overdue.title', body: 'nudge.overdueOne.body', action: 'planner', actionLabel: 'nudge.openStudies' },
  overdueMany: { title: 'nudge.overdue.title', body: 'nudge.overdueMany.body', action: 'planner', actionLabel: 'nudge.openStudies' },
  budgetOver: { title: 'nudge.budget.title', body: 'nudge.budgetOver.body', action: 'wallet', actionLabel: 'nudge.openFinance' },
  budgetOverWeek: { title: 'nudge.budget.title', body: 'nudge.budgetOverWeek.body', action: 'wallet', actionLabel: 'nudge.openFinance' },
  budgetNear: { title: 'nudge.budget.title', body: 'nudge.budgetNear.body', action: 'wallet', actionLabel: 'nudge.openFinance' },
  budgetNearWeek: { title: 'nudge.budget.title', body: 'nudge.budgetNearWeek.body', action: 'wallet', actionLabel: 'nudge.openFinance' },
} as const satisfies Record<NudgeKind, Omit<Nudge, 'kind' | 'params'>>;

function make(kind: NudgeKind, params: Record<string, number> = {}): Nudge {
  return { kind, params, ...NUDGES[kind] };
}

type BudgetFacts = { percentUsed: number | null; remainingCents: number | null };
// Over is decided by the money left, not the rounded percentage (99.96% rounds to 100.0 but is not over; rex review).
const isOver = (b: BudgetFacts) => b.percentUsed !== null && (b.remainingCents !== null ? b.remainingCents <= 0 : b.percentUsed >= 100);
const isNear = (b: BudgetFacts) => b.percentUsed !== null && b.percentUsed >= NUDGE_BUDGET_NEAR_PERCENT;
// A budget that is near but not over never reads "100%".
const nearPercent = (b: BudgetFacts) => Math.min(99, Math.floor(b.percentUsed!));

/**
 * The one nudge to show, or null. Order: a busy week with high stress, a busy week, overdue tasks, past the budget
 * (month, then week), nearly at the budget (month, then week). Money comes after the study rules, so on a busy week the
 * study nudge is shown first. The weekly budget counts too, so a student who only sets a weekly budget still gets one.
 */
export function nudgeFor(facts: DashboardFacts): Nudge | null {
  const { dueSoon, overdue } = facts.academic;
  const busy = dueSoon >= NUDGE_BUSY_DUE_SOON || overdue >= 1;
  const { checkIns, averageStress } = facts.wellness;
  if (busy && checkIns >= NUDGE_MIN_CHECK_INS && averageStress !== null && averageStress >= NUDGE_HIGH_STRESS) return make('busyStress');
  if (dueSoon >= NUDGE_BUSY_DUE_SOON) return make('busyDue', { count: dueSoon });
  if (overdue >= 1) return overdue === 1 ? make('overdueOne') : make('overdueMany', { count: overdue });
  const month = facts.finance;
  const week = facts.finance.week;
  if (isOver(month)) return make('budgetOver');
  if (isOver(week)) return make('budgetOverWeek');
  if (isNear(month)) return make('budgetNear', { percent: nearPercent(month) });
  if (isNear(week)) return make('budgetNearWeek', { percent: nearPercent(week) });
  return null;
}
