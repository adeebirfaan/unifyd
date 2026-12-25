import { useCallback, useState } from 'react';

import { useFocusEffect } from '@/hooks/useFocusEffect';
import { homeActiveDays, loadActiveDays, readCelebratedMilestone, saveCelebratedMilestone } from '@/lib/streakData';
import { goalReachedToday } from '@/lib/rewards';
import type { RewardGoal } from '@/lib/rewards';
import { currentStreak, longestStreakBefore, milestoneKey, milestoneToCelebrate, weekStrip } from '@/lib/streaks';
import type { CurrentStreak, StreakDay } from '@/lib/streaks';

/** `voucher` is the sample voucher this streak unlocked today, or null when it was already unlocked by an earlier run. */
export type StreakCelebration = { days: number; voucher: RewardGoal | null };
export type StreakSummary = { streak: CurrentStreak; week: StreakDay[]; milestone: StreakCelebration | null };

/**
 * Home's streak: re-read each time Home comes into focus. Null until it loads, and it stays null on a failed read
 * (Home then leaves the strip out rather than showing a wrong count). A reached milestone is shown once:
 * it is remembered as soon as it is handed to the screen.
 */
export function useStreak(userId: string | undefined): [StreakSummary | null, () => void] {
  const [summary, setSummary] = useState<StreakSummary | null>(null);
  useFocusEffect(useCallback(() => {
    if (!userId) return;
    let live = true;
    void (async () => {
      try {
        const now = new Date();
        const [days, celebrated] = await Promise.all([homeActiveDays.open(userId), readCelebratedMilestone(userId)]);
        const streak = currentStreak(days, now);
        const goal = goalReachedToday(streak, longestStreakBefore(days, now));
        const voucher = goal && celebrated !== milestoneKey(goal, now) ? goal : null;
        const reached = voucher ?? milestoneToCelebrate(streak, now, celebrated);
        const milestone = reached ? { days: reached, voucher } : null;
        if (milestone) await saveCelebratedMilestone(userId, milestoneKey(milestone.days, now));
        if (live) setSummary((previous) => ({ streak, week: weekStrip(days, now), milestone: milestone ?? (previous?.milestone && previous.streak.days === streak.days ? previous.milestone : null) }));
      } catch {
        // Keep what is shown; a network error should not invent or erase a streak.
      }
    })();
    return () => { live = false; };
  }, [userId]));
  const dismissMilestone = useCallback(() => setSummary((previous) => previous && { ...previous, milestone: null }), []);
  return [summary, dismissMilestone];
}

/**
 * The streak count only, for the chip in the Finance and Studies bands (2026-12-06). Unlike `useStreak` it never
 * reads or marks a milestone, so Home's one-time celebration is left for Home. Null until loaded or after a failed read.
 */
export function useStreakCount(userId: string | undefined): number | null {
  const [days, setDays] = useState<number | null>(null);
  useFocusEffect(useCallback(() => {
    if (!userId) return;
    let live = true;
    void (async () => {
      try {
        const now = new Date();
        const count = currentStreak(await loadActiveDays(userId, now), now).days;
        if (live) setDays(count);
      } catch {
        // Keep what is shown; a network error should not invent or erase a streak.
      }
    })();
    return () => { live = false; };
  }, [userId]));
  return days;
}
