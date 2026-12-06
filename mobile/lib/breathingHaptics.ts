import * as Haptics from 'expo-haptics';

import type { BreathPhase } from '@/lib/breathing';

// Soft taps so the breathing break can be followed with eyes closed (owner request 2026-12-07). Breathe in: one firm
// tap. Breathe out: two soft taps. Hold and rest: a light tick. Done: a success pattern. iOS stays silent in Low Power
// Mode or when system haptics are off; any failure is ignored, never shown.
const quiet = (promise: Promise<void>) => { promise.catch(() => undefined); };

export function phaseHaptic(phase: BreathPhase): void {
  if (phase === 'in') { quiet(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)); return; }
  if (phase === 'out') {
    quiet(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft));
    setTimeout(() => quiet(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft)), 140);
    return;
  }
  quiet(Haptics.selectionAsync());
}

export function doneHaptic(): void {
  quiet(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
}
