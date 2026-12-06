import AsyncStorage from '@react-native-async-storage/async-storage';

/** One flag per phone (not per account): the welcome tour shows once, before the first sign-in. */
export const WELCOME_SEEN_KEY = 'unifyd:welcome-seen';

/** True when the tour was already seen. A storage failure counts as seen, so the tour never blocks sign-in. */
export async function readWelcomeSeen(): Promise<boolean> {
  try { return (await AsyncStorage.getItem(WELCOME_SEEN_KEY)) === '1'; } catch { return true; }
}

export async function markWelcomeSeen(): Promise<void> {
  try { await AsyncStorage.setItem(WELCOME_SEEN_KEY, '1'); } catch { /* the tour may show once more; harmless */ }
}
