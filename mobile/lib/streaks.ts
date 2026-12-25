// Streaks (2026-12-06, owner decisions): one combined streak. A local day is active when the student logged an
// expense, saved a check-in, completed a task, or completed a Focus round that day. Worked out on the device from
// records that already exist (no table). Wording elsewhere stays gentle: a missed day is never called a loss.
// Pure: no imports.

export const STREAK_MILESTONES = [7, 30, 100] as const;
export type StreakMilestone = (typeof STREAK_MILESTONES)[number];

const pad = (value: number) => String(value).padStart(2, '0');
/** Local YYYY-MM-DD (same format as `localDateKey` in wellbeing.ts). */
export const dayKey = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/** The local days on which anything happened; unreadable timestamps are skipped. */
export function activeDays(timestamps: Iterable<string | null | undefined>): Set<string> {
  const days = new Set<string>();
  for (const value of timestamps) {
    const ms = value ? Date.parse(value) : NaN;
    if (Number.isFinite(ms)) days.add(dayKey(new Date(ms)));
  }
  return days;
}

export type CurrentStreak = { days: number; includesToday: boolean };

/**
 * Consecutive active days ending today, or ending yesterday while today is still open
 * (so the streak does not read as broken in the morning before anything is logged).
 */
export function currentStreak(days: ReadonlySet<string>, today: Date): CurrentStreak {
  const includesToday = days.has(dayKey(today));
  let cursor = includesToday ? today : addDays(today, -1);
  let count = 0;
  while (days.has(dayKey(cursor))) {
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return { days: count, includesToday };
}

/** The longest run without today, to tell a first-time streak length from a repeated one. */
export function longestStreakBefore(days: ReadonlySet<string>, today: Date): number {
  const before = new Set(days);
  before.delete(dayKey(today));
  return longestStreak(before);
}

/** The longest run of consecutive active days in the set. */
export function longestStreak(days: ReadonlySet<string>): number {
  let best = 0;
  for (const key of days) {
    const [year, month, day] = key.split('-').map(Number);
    const start = new Date(year, month - 1, day);
    if (days.has(dayKey(addDays(start, -1)))) continue; // only count from the first day of each run
    let length = 1;
    while (days.has(dayKey(addDays(start, length)))) length += 1;
    best = Math.max(best, length);
  }
  return best;
}

export type StreakDay = { date: string; dayOfMonth: number; active: boolean; isToday: boolean; future: boolean };

const streakDay = (date: Date, days: ReadonlySet<string>, todayKey: string): StreakDay => {
  const key = dayKey(date);
  return { date: key, dayOfMonth: date.getDate(), active: days.has(key), isToday: key === todayKey, future: key > todayKey };
};

/** This Monday–Sunday week, for the strip in Home's band. */
export function weekStrip(days: ReadonlySet<string>, today: Date): StreakDay[] {
  const monday = addDays(today, -((today.getDay() + 6) % 7));
  const todayKey = dayKey(today);
  return Array.from({ length: 7 }, (_, index) => streakDay(addDays(monday, index), days, todayKey));
}

export type StreakMonth = {
  year: number;
  /** 0–11. */
  month: number;
  /** Empty cells before day 1 in a Monday-first grid. */
  leadingBlanks: number;
  days: StreakDay[];
  activeCount: number;
};

/** One calendar month, Monday first, with active days marked and counted (future days never count). */
export function streakMonth(days: ReadonlySet<string>, year: number, month: number, today: Date): StreakMonth {
  const first = new Date(year, month, 1);
  const length = new Date(year, month + 1, 0).getDate();
  const todayKey = dayKey(today);
  const cells = Array.from({ length }, (_, index) => streakDay(new Date(year, month, index + 1), days, todayKey));
  return { year, month, leadingBlanks: (first.getDay() + 6) % 7, days: cells, activeCount: cells.filter((cell) => cell.active && !cell.future).length };
}

/** The month before or after, for the calendar's arrows. */
export function shiftMonth(year: number, month: number, by: number): { year: number; month: number } {
  const date = new Date(year, month + by, 1);
  return { year: date.getFullYear(), month: date.getMonth() };
}

/**
 * The milestone to celebrate now: only on the day it is reached (the streak includes today and equals the
 * milestone) and only once per milestone per streak run, tracked by the stored key.
 */
export function milestoneToCelebrate(streak: CurrentStreak, today: Date, celebrated: string | null): StreakMilestone | null {
  if (!streak.includesToday) return null;
  const milestone = STREAK_MILESTONES.find((value) => value === streak.days);
  if (!milestone) return null;
  return celebrated === milestoneKey(milestone, today) ? null : milestone;
}

/** Identifies one milestone reached on one day, so a celebration shows once. */
export const milestoneKey = (milestone: number, today: Date) => `${milestone}:${dayKey(today)}`;

/** The next milestone ahead, or null past the last one. */
export function nextMilestone(days: number): StreakMilestone | null {
  return STREAK_MILESTONES.find((value) => value > days) ?? null;
}
