/** How long an early read may wait for its screen; after this, the screen reads again. */
const EARLY_MS = 15_000;

/**
 * A read that starts as soon as the app knows who is signed in, while the profile loads and the screens are built, so
 * Home does not wait for those first (2026-12-25, slow on Android). Held in memory only and used once.
 */
export function earlyRead<T>(load: (userId: string) => Promise<T>) {
  let early: { userId: string; at: number; result: Promise<T> } | null = null;
  return {
    start(userId: string): void {
      const result = load(userId);
      // The screen that uses this read shows its error; without one there is nothing to report.
      result.catch(() => undefined);
      early = { userId, at: Date.now(), result };
    },
    /** The early read, or a new one when there is none for this student. */
    open(userId: string): Promise<T> {
      const ready = early;
      early = null;
      return ready && ready.userId === userId && Date.now() - ready.at < EARLY_MS ? ready.result : load(userId);
    },
  };
}
