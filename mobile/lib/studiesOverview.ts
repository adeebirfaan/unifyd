import type { FocusRecord } from '@/lib/focusInsights';
import type { TaskPriority, TaskRecord } from '@/lib/tasks';
import type { TimetableEntry } from '@/lib/timetable';

/**
 * Pure rules for the Studies (Planner) main page: the Priority tasks order, the Academic focus counts, and the
 * "starts in" time for today's next class. Everything comes from saved task and timetable fields and the device's
 * local time; nothing is predicted or invented.
 */

export const PRIORITY_PREVIEW_LIMIT = 3;

export type PriorityGroup = 'overdue' | 'today' | 'high' | 'medium' | 'low' | 'undated';
const GROUP_RANK: Record<PriorityGroup, number> = { overdue: 0, today: 1, high: 2, medium: 3, low: 4, undated: 5 };
const PRIORITY_RANK: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 };

/** The deadline in milliseconds, or null when it is missing or unreadable (shown as "No due date"). */
export function deadlineTime(task: Pick<TaskRecord, 'deadline'>): number | null {
  if (!task.deadline) return null;
  const time = Date.parse(task.deadline);
  return Number.isNaN(time) ? null : time;
}

const sameLocalDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const isOpen = (task: Pick<TaskRecord, 'status'>) => task.status !== 'completed';

/** Where an incomplete task falls in Priority tasks. Overdue and due-today come before the priority levels. */
export function priorityGroup(task: Pick<TaskRecord, 'deadline' | 'priority'>, now: Date): PriorityGroup {
  const time = deadlineTime(task);
  if (time === null) return 'undated';
  if (time < now.getTime()) return 'overdue';
  if (sameLocalDay(new Date(time), now)) return 'today';
  return task.priority;
}

/** The urgency shown on a row: only overdue or due later today, never for completed tasks. */
export function taskUrgency(task: Pick<TaskRecord, 'deadline' | 'priority' | 'status'>, now: Date): 'overdue' | 'today' | null {
  if (!isOpen(task)) return null;
  const group = priorityGroup(task, now);
  return group === 'overdue' || group === 'today' ? group : null;
}

/**
 * Incomplete tasks in the order to handle them:
 * 1. overdue, 2. due later today, 3–5. High, Medium, then Low by nearest deadline, 6. no readable deadline.
 * Within a group: nearest deadline, then higher priority, then the earlier created task, then the ID.
 * Completed tasks are never included.
 */
export function priorityTasks<T extends TaskRecord>(tasks: readonly T[], now: Date): T[] {
  return tasks.filter(isOpen).map((task) => ({ task, group: GROUP_RANK[priorityGroup(task, now)], time: deadlineTime(task) }))
    .sort((a, b) => a.group - b.group
      || (a.time ?? 0) - (b.time ?? 0)
      || PRIORITY_RANK[a.task.priority] - PRIORITY_RANK[b.task.priority]
      || (Date.parse(a.task.created_at) || 0) - (Date.parse(b.task.created_at) || 0)
      || a.task.id.localeCompare(b.task.id))
    .map(({ task }) => task);
}

/** Completed tasks for the full list, most recently completed first (the Planner's existing completed order). */
export function completedTasks<T extends TaskRecord>(tasks: readonly T[]): T[] {
  const doneAt = (task: TaskRecord) => Date.parse(task.completed_at ?? task.created_at) || 0;
  return tasks.filter((task) => !isOpen(task)).sort((a, b) => doneAt(b) - doneAt(a) || a.id.localeCompare(b.id));
}

export type AcademicFocus = { overdue: number; dueToday: number; upcoming: number; completed: number; total: number };

/** Counts for the Academic focus card. Upcoming = incomplete and due after today; undated tasks count only in total. */
export function academicFocus(tasks: readonly TaskRecord[], now: Date): AcademicFocus {
  const focus: AcademicFocus = { overdue: 0, dueToday: 0, upcoming: 0, completed: 0, total: tasks.length };
  for (const task of tasks) {
    if (!isOpen(task)) { focus.completed += 1; continue; }
    const group = priorityGroup(task, now);
    if (group === 'overdue') focus.overdue += 1;
    else if (group === 'today') focus.dueToday += 1;
    else if (group !== 'undated') focus.upcoming += 1;
  }
  return focus;
}

/** Whole minutes until a class that starts later today, or null for any other day. */
export function minutesUntilClass(startMinutes: number, daysAhead: number, now: Date): number | null {
  if (daysAhead !== 0) return null;
  const left = startMinutes - (now.getHours() * 60 + now.getMinutes());
  return left > 0 ? left : null;
}

// ---- Studies deck revamp (2026-12-06) ----

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
/** Whole local calendar days from `from` to `to` (negative when `to` is earlier). */
const calendarDays = (from: Date, to: Date) => Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / 86_400_000);
const mondayOf = (now: Date) => addDays(now, -((now.getDay() + 6) % 7));

export type WeekTasks = {
  overdue: number; dueToday: number;
  /** Open and due after today, within the next 7 calendar days. */
  nextSevenDays: number;
  /** Tasks with a deadline in this Monday–Sunday week (any status), and how many of them are completed. */
  weekDue: number; weekDone: number;
};

/** The Tasks card's figures: what is urgent, what is coming in the next 7 days, and this week's tasks done. */
export function weekTasks(tasks: readonly TaskRecord[], now: Date): WeekTasks {
  const result: WeekTasks = { overdue: 0, dueToday: 0, nextSevenDays: 0, weekDue: 0, weekDone: 0 };
  const monday = startOfDay(mondayOf(now)).getTime();
  const nextMonday = addDays(mondayOf(now), 7).getTime();
  const horizon = addDays(now, 8).getTime(); // the start of the 8th day from today
  for (const task of tasks) {
    const time = deadlineTime(task);
    if (time !== null && time >= monday && time < nextMonday) {
      result.weekDue += 1;
      if (!isOpen(task)) result.weekDone += 1;
    }
    if (!isOpen(task) || time === null) continue;
    const group = priorityGroup(task, now);
    if (group === 'overdue') result.overdue += 1;
    else if (group === 'today') result.dueToday += 1;
    else if (time < horizon) result.nextSevenDays += 1;
  }
  return result;
}

export type DueDescriptor =
  | { kind: 'none' }
  | { kind: 'overdue'; days: number } // calendar days late; 0 = earlier today
  | { kind: 'today' } | { kind: 'tomorrow' }
  | { kind: 'later'; days: number };

/** How a deadline relates to now, in local calendar days, for short wording ("Overdue by 2 days", "Due tomorrow"). */
export function dueDescriptor(task: Pick<TaskRecord, 'deadline'>, now: Date): DueDescriptor {
  const time = deadlineTime(task);
  if (time === null) return { kind: 'none' };
  const deadline = new Date(time);
  const days = calendarDays(now, deadline);
  if (time < now.getTime()) return { kind: 'overdue', days: Math.max(0, -days) };
  if (days === 0) return { kind: 'today' };
  if (days === 1) return { kind: 'tomorrow' };
  return { kind: 'later', days };
}

export type ScheduledClass = { entry: TimetableEntry; state: 'done' | 'now' | 'next' | 'later' };

/**
 * Today's classes by start time, each marked done (ended), now (in progress), next (the first one still to start),
 * or later. Classes with an unreadable time are left out.
 */
export function todaySchedule(entries: readonly TimetableEntry[], now: Date): ScheduledClass[] {
  const weekday = ((now.getDay() + 6) % 7) + 1;
  const minutes = now.getHours() * 60 + now.getMinutes();
  const toMin = (time: string | null) => { const match = /^(\d{1,2}):(\d{2})/.exec(time ?? ''); return match ? Number(match[1]) * 60 + Number(match[2]) : null; };
  const today = entries
    .map((entry) => ({ entry, start: toMin(entry.start_time), end: toMin(entry.end_time) }))
    .filter((item): item is { entry: TimetableEntry; start: number; end: number | null } => item.entry.day_of_week === weekday && item.start !== null)
    .sort((a, b) => a.start - b.start || a.entry.id.localeCompare(b.entry.id));
  let nextGiven = false;
  return today.map(({ entry, start, end }) => {
    const finish = end ?? start;
    if (finish <= minutes && start < minutes) return { entry, state: 'done' as const };
    if (start <= minutes) return { entry, state: 'now' as const };
    if (!nextGiven) { nextGiven = true; return { entry, state: 'next' as const }; }
    return { entry, state: 'later' as const };
  });
}

/** Focus time this Monday–Sunday week by subject (null = General study), most time first. Counts the day a round ended. */
export function weekFocusSubjects(records: readonly FocusRecord[], now: Date): { label: string | null; seconds: number }[] {
  const monday = startOfDay(mondayOf(now)).getTime();
  const nextMonday = addDays(mondayOf(now), 7).getTime();
  const groups = new Map<string, { label: string | null; seconds: number }>();
  for (const record of records) {
    const ended = Date.parse(record.endedAt);
    if (Number.isNaN(ended) || ended < monday || ended >= nextMonday) continue;
    const key = record.subjectLabel ?? '';
    const group = groups.get(key) ?? { label: record.subjectLabel, seconds: 0 };
    group.seconds += Math.max(0, record.focusSeconds);
    groups.set(key, group);
  }
  return [...groups.values()].filter((group) => group.seconds > 0)
    .sort((a, b) => b.seconds - a.seconds || Number(a.label === null) - Number(b.label === null) || (a.label ?? '').localeCompare(b.label ?? ''));
}

// ---- All tasks sheet groups and filters (2026-12-06; folded groups and combined filter 2026-12-23) ----

/** The All tasks groups, in display order. "week" is after today, within the next 7 days; "later" includes undated tasks. */
export const TASK_BUCKETS = ['overdue', 'today', 'week', 'later', 'done'] as const;
export type TaskBucket = (typeof TASK_BUCKETS)[number];

export function taskBucket(task: Pick<TaskRecord, 'deadline' | 'priority' | 'status'>, now: Date): TaskBucket {
  if (!isOpen(task)) return 'done';
  const group = priorityGroup(task, now);
  if (group === 'overdue' || group === 'today') return group;
  const time = deadlineTime(task);
  return time !== null && time < addDays(now, 8).getTime() ? 'week' : 'later';
}

export type TaskGroup<T> = { key: TaskBucket; tasks: T[]; defaultOpen: boolean };

/**
 * Tasks by due time, leaving out empty groups. Open tasks keep the Priority tasks order inside a group; Completed is most
 * recent first. Later and Completed start folded, unless nothing more urgent is listed: then the first group opens.
 */
export function taskGroups<T extends TaskRecord>(tasks: readonly T[], now: Date): TaskGroup<T>[] {
  const ordered = [...priorityTasks(tasks, now), ...completedTasks(tasks)];
  const groups = TASK_BUCKETS.map((key) => ({ key, tasks: ordered.filter((task) => taskBucket(task, now) === key) })).filter((group) => group.tasks.length > 0);
  return groups.map((group, index) => ({ ...group, defaultOpen: index === 0 || (group.key !== 'later' && group.key !== 'done') }));
}

/** One group and one subject at most; both must match. */
export type TaskFilter = { due: TaskBucket | null; subject: string | null };
export const NO_TASK_FILTER: TaskFilter = { due: null, subject: null };

/**
 * The All tasks sheet's filter and search. Search needs every word somewhere in the title, subject or description
 * (case- and accent-insensitive), together with the filter.
 */
export function filterTasks<T extends TaskRecord>(tasks: readonly T[], filter: TaskFilter, query: string, now: Date): T[] {
  const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const words = fold(query).split(/\s+/).filter(Boolean);
  return tasks.filter((task) => {
    if (filter.due !== null && taskBucket(task, now) !== filter.due) return false;
    if (filter.subject !== null && task.subject.trim() !== filter.subject) return false;
    if (!words.length) return true;
    const text = fold(`${task.title} ${task.subject} ${task.description ?? ''}`);
    return words.every((word) => text.includes(word));
  });
}

/** The subjects the student's tasks use (trimmed, non-empty), most tasks first, then by name. */
export function taskSubjects(tasks: readonly TaskRecord[]): string[] {
  const counts = new Map<string, number>();
  for (const task of tasks) { const subject = task.subject.trim(); if (subject) counts.set(subject, (counts.get(subject) ?? 0) + 1); }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([subject]) => subject);
}
