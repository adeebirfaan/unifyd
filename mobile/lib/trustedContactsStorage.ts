import AsyncStorage from '@react-native-async-storage/async-storage';

import type { TrustedContact } from '@/lib/trustedContacts';
import { parseTrustedContacts } from '@/lib/trustedContacts';

// "My people" stay on this phone only (2026-12-22): never sent to Supabase, the AI or anyone else.
const key = (userId: string) => `unifyd:trusted-contacts:${userId}`;

/**
 * The saved list, or null when it could not be read (or no one is signed in). Null is never "empty": the editor
 * must not save over a list it could not read, or it would wipe the student's people.
 */
export async function readTrustedContacts(userId: string | undefined): Promise<TrustedContact[] | null> {
  if (!userId) return null;
  try { return parseTrustedContacts(await AsyncStorage.getItem(key(userId))); } catch { return null; }
}

/** Resolves true when the list was saved, so the editor can show an error instead of pretending. */
export async function writeTrustedContacts(userId: string | undefined, contacts: readonly TrustedContact[]): Promise<boolean> {
  if (!userId) return false;
  try { await AsyncStorage.setItem(key(userId), JSON.stringify(contacts)); return true; } catch { return false; }
}
