import type { CheckInLevel } from '@/lib/moodEntries';
import type { MoodTrend } from '@/lib/moodTrends';

/**
 * Wellbeing polish (2026-12-07): small pure rules behind the Wellbeing deck and the History list. No scoring and no
 * interpretation: an average is only turned back into the student's own level words (owner rule: few, simple words).
 */

/** The nearest of the five levels to an average (3.5 rounds up to 4). */
export function levelFromAverage(value: number): CheckInLevel {
  return Math.min(5, Math.max(1, Math.round(value))) as CheckInLevel;
}

/** How many days in the trend have at least one check-in. */
export function daysCheckedIn(trend: Pick<MoodTrend, 'days'>): number {
  return trend.days.filter((day) => day.count > 0).length;
}

/** Monday = 1 … Sunday = 7, for the `timetable.dayShortN` keys. */
export function weekdayNumber(date: Date): number {
  return ((date.getDay() + 6) % 7) + 1;
}

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export type DayGroup<T> = { key: string; date: Date; relative: 'today' | 'yesterday' | null; rows: T[] };

/** Rows (already newest first) grouped by their local day, keeping their order. Invalid times are left out. */
export function groupByLocalDay<T extends { recorded_at: string }>(rows: readonly T[], now = new Date()): DayGroup<T>[] {
  const today = dayKey(now);
  const yesterday = dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const groups: DayGroup<T>[] = [];
  for (const row of rows) {
    const time = new Date(row.recorded_at);
    if (Number.isNaN(time.getTime())) continue;
    const key = dayKey(time);
    const last = groups[groups.length - 1];
    if (last && last.key === key) { last.rows.push(row); continue; }
    const existing = groups.find((group) => group.key === key);
    if (existing) { existing.rows.push(row); continue; }
    groups.push({ key, date: new Date(time.getFullYear(), time.getMonth(), time.getDate()), relative: key === today ? 'today' : key === yesterday ? 'yesterday' : null, rows: [row] });
  }
  return groups;
}

/** The first line of a note, trimmed, for a one-line preview; null when there is no note. */
export function notePreview(note: string | null): string | null {
  const line = note?.split(/\r?\n/).map((part) => part.trim()).find(Boolean);
  return line || null;
}
