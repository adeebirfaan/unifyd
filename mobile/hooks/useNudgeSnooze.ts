import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useState } from 'react';

import { useFocusEffect } from '@/hooks/useFocusEffect';
import { localDateKey } from '@/lib/wellbeing';

// Poof's heads-up snooze: the local date of the last Not now, per student, on the device. Shared by Home and Wellbeing,
// so hiding it in one place hides it in both for the day.
const snoozeKey = (userId: string) => `unifyd:wellbeing-nudge:${userId}`;

/**
 * Returns the stored Not now date (undefined until read, so nothing shows early) and a snooze action.
 * A read failure counts as snoozed, so the heads-up never nags.
 */
export function useNudgeSnooze(userId: string | undefined): [string | null | undefined, () => void] {
  const [notNowDate, setNotNowDate] = useState<string | null | undefined>(undefined);
  useFocusEffect(useCallback(() => {
    if (!userId) return;
    let active = true;
    AsyncStorage.getItem(snoozeKey(userId))
      .then((stored) => { if (active) setNotNowDate(stored); })
      .catch(() => { if (active) setNotNowDate(localDateKey(new Date())); });
    return () => { active = false; };
  }, [userId]));
  const snooze = useCallback(() => {
    const today = localDateKey(new Date());
    setNotNowDate(today);
    if (userId) AsyncStorage.setItem(snoozeKey(userId), today).catch(() => undefined);
  }, [userId]);
  return [notNowDate, snooze];
}
