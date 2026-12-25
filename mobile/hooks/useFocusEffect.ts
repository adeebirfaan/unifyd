import { useIsFocused } from 'expo-router';
import { useEffect } from 'react';

/**
 * Runs `effect` while this screen is the one in front, and its clean-up when the screen is left. Same use as Expo
 * Router's own `useFocusEffect` (wrap the effect in `useCallback`), and used instead of it everywhere in the app.
 * Expo Router 58.1's version waits for a "focus" signal that, when the app starts already signed in, is sent before the
 * first screen listens: Home then never loaded (2026-12-25, found on Android). This one reads the current state instead.
 */
export function useFocusEffect(effect: () => void | (() => void)): void {
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) return;
    return effect();
  }, [focused, effect]);
}
