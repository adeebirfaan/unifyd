// Shape-morph helpers for the welcome tour's logo-to-Poof transition (2026-12-06). Outlines are flat
// [x0, y0, x1, y1, ...] lists of equal length (see components/welcome/poofMorphShapes.ts); pure, so Node tests run it.

export type Outline = readonly number[];
export type Dot = { cx: number; cy: number; r: number };

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** Smooth ease in and out (cubic). */
export function easeInOut(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/** Point-by-point blend of two outlines (t is clamped to 0–1). */
export function blendOutlines(a: Outline, b: Outline, t: number): number[] {
  if (a.length !== b.length) throw new Error('Outlines must have the same number of points');
  const f = clamp01(t);
  return a.map((value, index) => value + (b[index]! - value) * f);
}

/**
 * The outline at a point of the whole morph: start → middle over [0, split], then middle → end.
 * Each half is eased on its own, so the shape settles into the middle blob before puffing out.
 */
export function morphOutline(start: Outline, middle: Outline, end: Outline, progress: number, split = 0.45): number[] {
  const p = clamp01(progress);
  return p <= split ? blendOutlines(start, middle, easeInOut(p / split)) : blendOutlines(middle, end, easeInOut((p - split) / (1 - split)));
}

/** A closed, smooth SVG path through an outline: quadratic curves between the midpoints of neighbouring points. */
export function outlinePath(points: Outline): string {
  const count = points.length / 2;
  if (count < 3) return '';
  const x = (i: number) => points[((i % count) + count) % count * 2]!;
  const y = (i: number) => points[((i % count) + count) % count * 2 + 1]!;
  const mid = (i: number) => `${((x(i) + x(i + 1)) / 2).toFixed(1)},${((y(i) + y(i + 1)) / 2).toFixed(1)}`;
  let d = `M${mid(-1)}`;
  for (let i = 0; i < count; i++) d += `Q${x(i).toFixed(1)},${y(i).toFixed(1)} ${mid(i)}`;
  return `${d}Z`;
}

/** Blend between two #RRGGBB colours. */
export function mixColour(from: string, to: string, t: number): string {
  const f = clamp01(t);
  const channel = (hex: string, index: number) => parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16);
  const parts = [0, 1, 2].map((index) => Math.round(channel(from, index) + (channel(to, index) - channel(from, index)) * f));
  return `#${parts.map((value) => value.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

/** The logo's dot on its way to Poof's own dot: an eased glide with a small upward arc. */
export function dotAt(from: Dot, to: Dot, t: number, lift = 26): Dot {
  const f = easeInOut(t);
  return { cx: from.cx + (to.cx - from.cx) * f, cy: from.cy + (to.cy - from.cy) * f - Math.sin(Math.PI * f) * lift, r: from.r + (to.r - from.r) * f };
}
