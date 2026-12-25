import { useCallback, useState } from 'react';

import { useFocusEffect } from '@/hooks/useFocusEffect';
import { unseenNotifications } from '@/lib/notifications';
import { loadNotifications, readSeenNotifications } from '@/lib/notificationsData';

/**
 * How many inbox items the student has not seen yet (quiet items never count), re-read each time the
 * screen comes into focus, so returning from the inbox clears the dot. A failed read leaves the last value.
 */
export function useNotificationBadge(userId: string | undefined): number {
  const [unseen, setUnseen] = useState(0);
  useFocusEffect(useCallback(() => {
    if (!userId) return;
    let live = true;
    void (async () => {
      try {
        const [items, seen] = await Promise.all([loadNotifications(userId), readSeenNotifications(userId)]);
        if (live) setUnseen(unseenNotifications(items, seen).length);
      } catch {
        // Keep the previous value: a network error should neither invent nor hide alerts.
      }
    })();
    return () => { live = false; };
  }, [userId]));
  return unseen;
}
