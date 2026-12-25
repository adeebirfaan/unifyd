import AsyncStorage from '@react-native-async-storage/async-storage';

import { earlyRead } from '@/lib/earlyRead';
import { activeDays } from '@/lib/streaks';
import { supabase } from '@/lib/supabase';

const PAGE_SIZE = 500;
/** How far back activity is read: enough for the calendar's past year and the longest streak in it. */
export const STREAK_WINDOW_DAYS = 400;
// The last milestone celebrated (`<milestone>:<day>`), a device preference per student.
const milestoneStorageKey = (userId: string) => `unifyd:streak-milestone:${userId}`;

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

export function streakWindowStart(now = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - STREAK_WINDOW_DAYS);
}

/**
 * The student's active days: when an expense was logged (`created_at`, not the receipt's date), a check-in was saved,
 * a task was completed, or a Focus round was completed. Only timestamps are read; RLS is the boundary and every
 * query also filters by user. A missing Focus table never blocks the streak.
 */
export async function loadActiveDays(userId: string, now = new Date()): Promise<Set<string>> {
  const since = streakWindowStart(now).toISOString();
  const [expenses, moods, tasks, focus] = await Promise.all([
    readAll<{ created_at: string }>((from, to) => supabase.from('expenses').select('created_at')
      .eq('user_id', userId).gte('created_at', since).order('id').range(from, to)),
    readAll<{ recorded_at: string }>((from, to) => supabase.from('mood_entries').select('recorded_at')
      .eq('user_id', userId).gte('recorded_at', since).order('id').range(from, to)),
    readAll<{ completed_at: string | null }>((from, to) => supabase.from('tasks').select('completed_at')
      .eq('user_id', userId).gte('completed_at', since).order('id').range(from, to)),
    readAll<{ ended_at: string }>((from, to) => supabase.from('focus_sessions').select('ended_at')
      .eq('user_id', userId).eq('status', 'completed').gte('ended_at', since).order('id').range(from, to)).catch(() => []),
  ]);
  return activeDays([
    ...expenses.map((row) => row.created_at), ...moods.map((row) => row.recorded_at),
    ...tasks.map((row) => row.completed_at), ...focus.map((row) => row.ended_at),
  ]);
}

/** Home's first streak read, started with the cards so they appear together and the page does not jump. */
export const homeActiveDays = earlyRead((userId: string) => loadActiveDays(userId));

export async function readCelebratedMilestone(userId: string): Promise<string | null> {
  try { return await AsyncStorage.getItem(milestoneStorageKey(userId)); } catch { return null; }
}

export async function saveCelebratedMilestone(userId: string, key: string): Promise<void> {
  try { await AsyncStorage.setItem(milestoneStorageKey(userId), key); } catch { /* a repeat celebration is harmless */ }
}
