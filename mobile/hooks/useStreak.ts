import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { loadActiveDays, readCelebratedMilestone, saveCelebratedMilestone } from '@/lib/streakData';
import { currentStreak, milestoneKey, milestoneToCelebrate, weekStrip } from '@/lib/streaks';
import type { CurrentStreak, StreakDay, StreakMilestone } from '@/lib/streaks';

export type StreakSummary = { streak: CurrentStreak; week: StreakDay[]; milestone: StreakMilestone | null };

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
        const [days, celebrated] = await Promise.all([loadActiveDays(userId, now), readCelebratedMilestone(userId)]);
        const streak = currentStreak(days, now);
        const milestone = milestoneToCelebrate(streak, now, celebrated);
        if (milestone) await saveCelebratedMilestone(userId, milestoneKey(milestone, now));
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
