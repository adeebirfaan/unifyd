import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { parsePaymentQr, qrFileName } from '@/lib/paymentQr';

// The student's payment QR stays on this phone only (2026-12-22): never sent to Supabase, the AI or anyone else.
// It leaves the phone only inside a request picture that the student shares.
const key = (userId: string) => `unifyd:payment-qr:${userId}`;
const folder = () => new Directory(Paths.document, 'payment-qr');

export type SavedPaymentQr = { name: string; uri: string; width: number; height: number };
export type PickedQr = { uri: string; width: number; height: number };

/** Copies the picked picture out of the picker's temporary folder. On the web it is kept as a data URL. */
async function keepImage(userId: string, uri: string): Promise<string> {
  if (Platform.OS === 'web') {
    const blob = await fetch(uri).then((response) => response.blob());
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('unreadable'));
      reader.readAsDataURL(blob);
    });
  }
  const target = folder();
  if (!target.exists) target.create({ intermediates: true });
  const name = qrFileName(userId, Date.now(), uri);
  await new File(uri).copy(new File(target, name));
  return name;
}

function dropImage(image: string) {
  if (Platform.OS === 'web') return;
  try { const file = new File(folder(), image); if (file.exists) file.delete(); } catch { /* A leftover file is harmless. */ }
}

/** The saved QR, or null when there is none. Throws when the phone's storage could not be read. */
export async function readPaymentQr(userId: string): Promise<SavedPaymentQr | null> {
  const record = parsePaymentQr(await AsyncStorage.getItem(key(userId)));
  if (!record) return null;
  const { image, ...rest } = record;
  if (Platform.OS === 'web') return { ...rest, uri: image };
  const file = new File(folder(), image);
  return file.exists ? { ...rest, uri: file.uri } : null;
}

/** Saves the name, and the picture when a new one was picked. Resolves true only when it was saved. */
export async function savePaymentQr(userId: string, name: string, picked: PickedQr | null): Promise<boolean> {
  let added: string | null = null;
  try {
    const previous = parsePaymentQr(await AsyncStorage.getItem(key(userId)));
    if (picked) added = await keepImage(userId, picked.uri);
    const next = picked && added ? { image: added, width: picked.width, height: picked.height } : previous && { image: previous.image, width: previous.width, height: previous.height };
    if (!next) return false;
    await AsyncStorage.setItem(key(userId), JSON.stringify({ name: name.trim(), ...next }));
    if (added && previous) dropImage(previous.image);
    return true;
  } catch {
    if (added) dropImage(added);
    return false;
  }
}

export async function removePaymentQr(userId: string): Promise<boolean> {
  try {
    const previous = parsePaymentQr(await AsyncStorage.getItem(key(userId)));
    await AsyncStorage.removeItem(key(userId));
    if (previous) dropImage(previous.image);
    return true;
  } catch { return false; }
}
