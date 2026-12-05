// Blue shades for the Home deck's module cards (2026-12 colour revamp, owner decision: blue family only, so the
// brand colour carries every card). All are deep enough for white text (at least 4.5:1); the old green, purple,
// amber and grey shades were removed, and a stored old choice falls back to that card's default.
export const CARD_SHADES = {
  royal: '#0B5BD3',
  navy: '#0F2E6B',
  midnight: '#111B33',
  ocean: '#0A4C7D',
  indigo: '#2F3C8F',
  slate: '#33507A',
} as const;
export type CardShade = keyof typeof CARD_SHADES;
export const CARD_SHADE_IDS = Object.keys(CARD_SHADES) as CardShade[];

export const MODULE_CARD_KEYS = ['money', 'studies', 'wellbeing'] as const;
export type ModuleCardKey = (typeof MODULE_CARD_KEYS)[number];
export type CardShadeChoice = Record<ModuleCardKey, CardShade>;

export const DEFAULT_CARD_SHADES: Readonly<CardShadeChoice> = {
  money: 'royal',
  studies: 'navy',
  wellbeing: 'indigo',
};

// Each student's choice is kept on this device, like quick-action shortcuts.
export const cardShadesStorageKey = (userId: string) => `unifyd:card-shades:${userId}`;

export function isCardShade(value: unknown): value is CardShade {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(CARD_SHADES, value);
}

/** Reads a stored choice; any missing or unknown value falls back to that card's default. */
export function parseCardShades(raw: string | null): CardShadeChoice {
  let stored: Record<string, unknown> = {};
  try {
    const value: unknown = raw ? JSON.parse(raw) : null;
    if (value && typeof value === 'object' && !Array.isArray(value)) stored = value as Record<string, unknown>;
  } catch { /* fall back to defaults */ }
  const choice = { ...DEFAULT_CARD_SHADES };
  for (const key of MODULE_CARD_KEYS) {
    const shade = stored[key];
    if (isCardShade(shade)) choice[key] = shade;
  }
  return choice;
}
