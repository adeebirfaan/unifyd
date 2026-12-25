import { useCallback, useRef, useState } from 'react';

import { useFocusEffect } from '@/hooks/useFocusEffect';
import { buildReminderHistory } from '@/lib/reminderHistory';
import type { ReminderHistoryTask } from '@/lib/reminderHistory';
import { supabase } from '@/lib/supabase';

const PAGE_SIZE = 500;
export type ReminderHistory = ReturnType<typeof buildReminderHistory>;
export type ReminderHistoryState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; history: ReminderHistory };

/** Reminder history (derived from tasks: deadline minus the chosen offset), loaded each time the screen is focused. */
export function useReminderHistory(userId: string | undefined) {
  const [state, setState] = useState<ReminderHistoryState>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const request = useRef(0);

  const load = useCallback(async (pull = false) => {
    const version = ++request.current;
    if (pull) setRefreshing(true); else setState({ status: 'loading' });
    try {
      if (!userId) throw new Error('No session');
      const tasks: ReminderHistoryTask[] = [];
      for (let offset = 0; ; offset += PAGE_SIZE) {
        const { data, error } = await supabase.from('tasks')
          .select('id,title,subject,deadline,status,completed_at,reminder_offset_minutes')
          .eq('user_id', userId).not('reminder_offset_minutes', 'is', null)
          .order('id').range(offset, offset + PAGE_SIZE - 1);
        if (error) throw error;
        tasks.push(...(data ?? []) as ReminderHistoryTask[]);
        if ((data?.length ?? 0) < PAGE_SIZE) break;
      }
      if (version === request.current) setState({ status: 'ready', history: buildReminderHistory(tasks) });
    } catch {
      if (version === request.current) setState({ status: 'error' });
    } finally {
      if (version === request.current) setRefreshing(false);
    }
  }, [userId]);

  useFocusEffect(useCallback(() => {
    void load();
    return () => { ++request.current; };
  }, [load]));

  return { state, refreshing, load };
}
