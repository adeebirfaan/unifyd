import AsyncStorage from '@react-native-async-storage/async-storage';

import type { BreathingPrefs } from '@/lib/breathing';
import { DEFAULT_BREATHING_PREFS, parseBreathingPrefs } from '@/lib/breathing';

// The breathing break remembers the last pattern, length and vibration choice on this device only (2026-12-07).
const key = (userId: string) => `unifyd:breathing:${userId}`;

export async function readBreathingPrefs(userId: string | undefined): Promise<BreathingPrefs> {
  if (!userId) return DEFAULT_BREATHING_PREFS;
  try { return parseBreathingPrefs(await AsyncStorage.getItem(key(userId))); } catch { return DEFAULT_BREATHING_PREFS; }
}

export function writeBreathingPrefs(userId: string | undefined, prefs: BreathingPrefs): void {
  if (!userId) return;
  AsyncStorage.setItem(key(userId), JSON.stringify(prefs)).catch(() => undefined);
}
