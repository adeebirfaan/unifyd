// Breathing break timing (Wellbeing Phase 2, SRS-FR-1102; patterns, holds and lengths added 2026-12-07 at the owner's
// request: "there is no stoppage time in between"). Pure: time comes in as elapsed ms from the start, so the screen
// works it out from one start timestamp and ticks only redraw.

export type BreathPhase = 'in' | 'holdIn' | 'out' | 'holdOut';
export type BreathPatternId = 'calm' | 'box' | 'deep';
export type BreathPattern = { id: BreathPatternId; phases: readonly { phase: BreathPhase; seconds: number }[] };

/** Calm: a longer breath out with short pauses (the default). Box: four equal sides. Deep: 4-7-8, slower. */
export const BREATH_PATTERNS: readonly BreathPattern[] = [
  { id: 'calm', phases: [{ phase: 'in', seconds: 4 }, { phase: 'holdIn', seconds: 2 }, { phase: 'out', seconds: 6 }, { phase: 'holdOut', seconds: 2 }] },
  { id: 'box', phases: [{ phase: 'in', seconds: 4 }, { phase: 'holdIn', seconds: 4 }, { phase: 'out', seconds: 4 }, { phase: 'holdOut', seconds: 4 }] },
  { id: 'deep', phases: [{ phase: 'in', seconds: 4 }, { phase: 'holdIn', seconds: 7 }, { phase: 'out', seconds: 8 }] },
];
export const DEFAULT_PATTERN: BreathPattern = BREATH_PATTERNS[0];
export const BREATH_LENGTHS = [1, 3, 5] as const;
export type BreathLength = (typeof BREATH_LENGTHS)[number];
export const DEFAULT_LENGTH: BreathLength = 1;
/** "Get ready" before the first breath, so nobody is rushed into it. */
export const LEAD_IN_MS = 3_000;

export function patternById(id: unknown): BreathPattern {
  return BREATH_PATTERNS.find((pattern) => pattern.id === id) ?? DEFAULT_PATTERN;
}

export function isBreathLength(value: unknown): value is BreathLength {
  return BREATH_LENGTHS.includes(value as BreathLength);
}

export function cycleMs(pattern: BreathPattern): number {
  return pattern.phases.reduce((sum, part) => sum + part.seconds * 1000, 0);
}

/** Whole cycles closest to the chosen minutes (at least one), so a session never stops mid-breath. */
export function sessionCycles(pattern: BreathPattern, minutes: BreathLength): number {
  return Math.max(1, Math.round((minutes * 60_000) / cycleMs(pattern)));
}

/** Breathing time only, without the lead-in. */
export function sessionMs(pattern: BreathPattern, minutes: BreathLength): number {
  return sessionCycles(pattern, minutes) * cycleMs(pattern);
}

export type BreathStep =
  | { done: false; lead: true; secondsLeft: number }
  | {
      done: false; lead: false; phase: BreathPhase; phaseIndex: number; cycle: number; cycles: number;
      /** This phase's length and how far into it we are. */
      phaseMs: number; phaseElapsedMs: number;
      /** The count shown: 1, 2, 3 … up to the phase's seconds (counting up, never down). */
      count: number;
      /** Time left in the whole session, for the progress line. */
      sessionLeftMs: number; sessionProgress: number;
    }
  | { done: true };

/** Where a session is after `elapsedMs` (lead-in included). A clock moved backwards counts as the start. */
export function breathStep(elapsedMs: number, pattern: BreathPattern = DEFAULT_PATTERN, minutes: BreathLength = DEFAULT_LENGTH): BreathStep {
  const elapsed = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
  if (elapsed < LEAD_IN_MS) return { done: false, lead: true, secondsLeft: Math.ceil((LEAD_IN_MS - elapsed) / 1000) };
  const breathing = elapsed - LEAD_IN_MS;
  const total = sessionMs(pattern, minutes);
  if (breathing >= total) return { done: true };
  const length = cycleMs(pattern);
  const cycle = Math.floor(breathing / length);
  let within = breathing - cycle * length;
  let phaseIndex = 0;
  while (within >= pattern.phases[phaseIndex].seconds * 1000) {
    within -= pattern.phases[phaseIndex].seconds * 1000;
    phaseIndex++;
  }
  const part = pattern.phases[phaseIndex];
  const phaseMs = part.seconds * 1000;
  return {
    done: false, lead: false, phase: part.phase, phaseIndex, cycle, cycles: sessionCycles(pattern, minutes),
    phaseMs, phaseElapsedMs: within, count: Math.min(part.seconds, Math.floor(within / 1000) + 1),
    sessionLeftMs: total - breathing, sessionProgress: breathing / total,
  };
}

/** "2:40" for the time left; rounds up so it reaches 0:00 only at the end. */
export function formatTimeLeft(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export type BreathingPrefs = { pattern: BreathPatternId; length: BreathLength; haptics: boolean };
export const DEFAULT_BREATHING_PREFS: BreathingPrefs = { pattern: DEFAULT_PATTERN.id, length: DEFAULT_LENGTH, haptics: true };

/** The device's saved choice; anything unreadable falls back field by field to the defaults. */
export function parseBreathingPrefs(raw: string | null): BreathingPrefs {
  try {
    const value = raw ? JSON.parse(raw) as Partial<Record<keyof BreathingPrefs, unknown>> : {};
    return {
      pattern: patternById(value.pattern).id,
      length: isBreathLength(value.length) ? value.length : DEFAULT_LENGTH,
      haptics: typeof value.haptics === 'boolean' ? value.haptics : true,
    };
  } catch { return DEFAULT_BREATHING_PREFS; }
}
