import { levelFromAverage } from '@/lib/wellbeingOverview';

// Five different icons per row, because the check-in shows icons without words (filled = the stronger end).
export const MOOD_ICONS = ['sad', 'sad-outline', 'remove-circle-outline', 'happy-outline', 'happy'] as const;
export const STRESS_ICONS = ['leaf', 'leaf-outline', 'pulse-outline', 'flame-outline', 'flame'] as const;

/**
 * Stress colours, Very light to Very heavy (owner decision 2026-12-09): one amber family that deepens as stress rises,
 * never a red/green traffic light (no alarm, no score, and colour-blind safe because height or the word still carries
 * the value). On white cards the shades darken; on the Navy card they warm from pale yellow to orange.
 */
export const STRESS_SHADES = ['#B07A00', '#A86800', '#9C5600', '#8A4500', '#733400'] as const; // each ≥ 3:1 on white
/** Stress words on white (4.5:1 or more). */
export const STRESS_TEXT = '#8A4500';
/** On the Navy card and in dark mode. */
export const STRESS_SHADES_ON_DARK = ['#FFF1B8', '#FFE08A', '#FFC93C', '#FFA62B', '#FF8A3D'] as const;
export const STRESS_TEXT_ON_DARK = '#FFC93C';
/** The line colour for stress in the 30-day chart. */
export const stressLine = (onDark: boolean) => (onDark ? '#FFA62B' : STRESS_TEXT);

/** The shade for a stress level or a day's average (1 to 5). */
export function stressShade(value: number, onDark = false) {
  return (onDark ? STRESS_SHADES_ON_DARK : STRESS_SHADES)[levelFromAverage(value) - 1];
}
