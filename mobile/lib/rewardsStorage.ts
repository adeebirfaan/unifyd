import AsyncStorage from '@react-native-async-storage/async-storage';

import { parseVouchers } from '@/lib/rewards';
import type { Voucher } from '@/lib/rewards';

// Sample vouchers stay on this phone only (2026-12-24): never sent to Supabase, the AI or anyone else.
const key = (userId: string) => `unifyd:rewards:${userId}`;

/** Throws when the phone's storage could not be read, so a list that was not read is never saved over. */
export async function readVouchers(userId: string): Promise<Voucher[]> {
  return parseVouchers(await AsyncStorage.getItem(key(userId)));
}

export async function writeVouchers(userId: string, vouchers: readonly Voucher[]): Promise<void> {
  await AsyncStorage.setItem(key(userId), JSON.stringify(vouchers));
}
