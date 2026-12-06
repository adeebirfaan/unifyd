// Notifications inbox (2026-12-06, owner-approved addition). Everything here is worked out on the device from
// records the student already has; nothing is stored on a server and no new table exists. Pure: no imports.

export const DUE_SOON_HOURS = 48;
export const BUDGET_NEAR_PERCENT = 80;
const HOUR_MS = 3_600_000;

export type NotificationKind =
  | 'taskOverdue' | 'budgetOver' | 'subscriptionOverdue' | 'subscriptionToday'
  | 'taskDue' | 'budgetNear' | 'subscriptionSoon' | 'checkIn';

/** Inbox order: what has already gone wrong, then what is due now, then what is coming, then the gentle invite. */
const PRIORITY: Record<NotificationKind, number> = {
  taskOverdue: 0, budgetOver: 1, subscriptionOverdue: 2, subscriptionToday: 3, taskDue: 4, budgetNear: 5, subscriptionSoon: 6, checkIn: 7,
};

export type BudgetPeriod = 'monthly' | 'weekly';

export type NotificationItem = {
  /** Stable for the same event, so "seen" survives reloads; a new period or date makes a new item. */
  id: string;
  kind: NotificationKind;
  /** Quiet items appear in the list but never light the bell's dot (the check-in invite must not nag). */
  quiet: boolean;
  /** Task title or subscription name (the student's own data, shown only on this device). */
  name?: string;
  /** Task deadline (ISO time) or billing date (YYYY-MM-DD). */
  date?: string;
  taskId?: string;
  budget?: { period: BudgetPeriod; percent: number };
};

export type NotificationTask = { id: string; title: string; deadline: string | null; status: string };
export type NotificationSubscription = { id: string; name: string; date: string; status: 'overdue' | 'today' | 'soon' };
export type NotificationBudget = { period: BudgetPeriod; start: string; budgetCents: number | null; spentCents: number };

export type NotificationInput = {
  now: Date;
  tasks: readonly NotificationTask[];
  /** Already filtered by `attentionSubscriptions` (active plans needing attention). */
  subscriptions: readonly NotificationSubscription[];
  budgets: readonly NotificationBudget[];
  /** `null` when today's check-ins could not be read: then no invite is shown. */
  checkedInToday: boolean | null;
  /** Local YYYY-MM-DD for today, used in the invite's ID. */
  today: string;
};

/** Whole-number percent used, rounded down so 79.9% never reads as "80% used". */
export function percentUsed(spentCents: number, budgetCents: number): number {
  return Math.floor((spentCents * 100) / budgetCents);
}

export function buildNotifications(input: NotificationInput): NotificationItem[] {
  const nowMs = input.now.getTime();
  const items: NotificationItem[] = [];

  for (const task of input.tasks) {
    if (task.status !== 'pending' && task.status !== 'ongoing') continue;
    const deadlineMs = task.deadline ? Date.parse(task.deadline) : NaN;
    if (!Number.isFinite(deadlineMs)) continue;
    if (deadlineMs < nowMs) items.push({ id: `task-overdue:${task.id}:${task.deadline}`, kind: 'taskOverdue', quiet: false, name: task.title, date: task.deadline!, taskId: task.id });
    else if (deadlineMs - nowMs <= DUE_SOON_HOURS * HOUR_MS) items.push({ id: `task-due:${task.id}:${task.deadline}`, kind: 'taskDue', quiet: false, name: task.title, date: task.deadline!, taskId: task.id });
  }

  for (const subscription of input.subscriptions) {
    const kind = subscription.status === 'overdue' ? 'subscriptionOverdue' : subscription.status === 'today' ? 'subscriptionToday' : 'subscriptionSoon';
    items.push({ id: `${kind}:${subscription.id}:${subscription.date}`, kind, quiet: false, name: subscription.name, date: subscription.date });
  }

  for (const budget of input.budgets) {
    if (budget.budgetCents === null || budget.budgetCents <= 0) continue;
    const percent = percentUsed(budget.spentCents, budget.budgetCents);
    // Over means spending went past the budget, not merely reached it.
    if (budget.spentCents > budget.budgetCents) items.push({ id: `budget-over:${budget.period}:${budget.start}`, kind: 'budgetOver', quiet: false, budget: { period: budget.period, percent } });
    else if (percent >= BUDGET_NEAR_PERCENT) items.push({ id: `budget-near:${budget.period}:${budget.start}`, kind: 'budgetNear', quiet: false, budget: { period: budget.period, percent } });
  }

  if (input.checkedInToday === false) items.push({ id: `checkin:${input.today}`, kind: 'checkIn', quiet: true });

  const order = (item: NotificationItem) => item.date ?? '';
  return items.sort((a, b) => PRIORITY[a.kind] - PRIORITY[b.kind] || order(a).localeCompare(order(b)) || a.id.localeCompare(b.id));
}

/** Items the student has not seen yet; quiet items never count. */
export function unseenNotifications(items: readonly NotificationItem[], seen: ReadonlySet<string>): NotificationItem[] {
  return items.filter((item) => !item.quiet && !seen.has(item.id));
}

/** What to remember after the inbox is opened: exactly the IDs shown now, so the stored list never grows without limit. */
export function seenAfterOpening(items: readonly NotificationItem[]): string[] {
  return items.map((item) => item.id);
}

/** Reads the stored list defensively: anything that is not a list of strings counts as nothing seen. */
export function parseSeen(raw: string | null): Set<string> {
  if (!raw) return new Set();
  try {
    const value: unknown = JSON.parse(raw);
    return new Set(Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []);
  } catch {
    return new Set();
  }
}

/** The inbox's sections, in this fixed order: deadlines are usually the most time-sensitive (owner decision 2026-12-06). */
export const NOTIFICATION_MODULES = ['studies', 'finance', 'wellbeing'] as const;
export type NotificationModule = (typeof NOTIFICATION_MODULES)[number];

export function notificationModule(kind: NotificationKind): NotificationModule {
  if (kind === 'taskOverdue' || kind === 'taskDue') return 'studies';
  if (kind === 'checkIn') return 'wellbeing';
  return 'finance';
}

/** Items grouped by module in the fixed order, keeping their urgency order inside each group; empty groups are left out. */
export function groupNotifications(items: readonly NotificationItem[]): { module: NotificationModule; items: NotificationItem[] }[] {
  return NOTIFICATION_MODULES
    .map((module) => ({ module, items: items.filter((item) => notificationModule(item.kind) === module) }))
    .filter((group) => group.items.length > 0);
}
