// Poof Rewards (2026-12-24, lecturer feedback): sample vouchers unlocked by streak goals. Everything is a demonstration:
// the shops are made up, the codes are made on this phone and nothing can be redeemed. No points and no rankings.
// Pure helpers (no imports) so the unit tests can load them directly; storage is in rewardsStorage.ts.

export const REWARD_GOALS = [3, 7, 14, 30, 100] as const;
export type RewardGoal = (typeof REWARD_GOALS)[number];

/** An unlocked voucher. It is kept for good: a missed day never takes one back. */
export type Voucher = { goal: RewardGoal; code: string; used: boolean };

const isGoal = (value: unknown): value is RewardGoal => (REWARD_GOALS as readonly unknown[]).includes(value);
/** No 0/O, 1/I/L: a code can be read aloud without mix-ups. */
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE = /^POOF\d{1,3}-[A-Z0-9]{4}$/;

/** A sample code such as "POOF7-K4M2". It has no value, so plain randomness is enough. */
export function voucherCode(goal: RewardGoal, random: () => number = Math.random): string {
  return `POOF${goal}-${Array.from({ length: 4 }, () => LETTERS[Math.floor(random() * LETTERS.length)]).join('')}`;
}

/** Reads the saved vouchers; anything broken or repeated is dropped, and its goal simply unlocks again. */
export function parseVouchers(raw: string | null): Voucher[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    const vouchers: Voucher[] = [];
    for (const item of value) {
      if (!item || typeof item !== 'object') continue;
      const { goal, code, used } = item as Record<string, unknown>;
      if (!isGoal(goal) || typeof code !== 'string' || !CODE.test(code) || vouchers.some((voucher) => voucher.goal === goal)) continue;
      vouchers.push({ goal, code, used: used === true });
    }
    return vouchers;
  } catch { return []; }
}

/** Adds a voucher for every goal the longest streak has reached. Returns the same list when nothing is new. */
export function unlockVouchers(vouchers: readonly Voucher[], longest: number, random: () => number = Math.random): readonly Voucher[] {
  const missing = REWARD_GOALS.filter((goal) => longest >= goal && !vouchers.some((voucher) => voucher.goal === goal));
  return missing.length ? [...vouchers, ...missing.map((goal) => ({ goal, code: voucherCode(goal, random), used: false }))] : vouchers;
}

/**
 * The goal reached today for the first time, for Home's celebration, or null. `longestBefore` is the longest run without
 * today: when it already reached the goal, that voucher was unlocked earlier and is not announced again.
 */
export const goalReachedToday = (streak: { days: number; includesToday: boolean }, longestBefore: number): RewardGoal | null =>
  streak.includesToday && longestBefore < streak.days ? REWARD_GOALS.find((goal) => goal === streak.days) ?? null : null;

export const setVoucherUsed = (vouchers: readonly Voucher[], goal: RewardGoal, used: boolean): Voucher[] =>
  vouchers.map((voucher) => voucher.goal === goal ? { ...voucher, used } : voucher);

/** The first goal still locked, or null when every voucher is unlocked. */
export const nextGoal = (vouchers: readonly Voucher[]): RewardGoal | null =>
  REWARD_GOALS.find((goal) => !vouchers.some((voucher) => voucher.goal === goal)) ?? null;
