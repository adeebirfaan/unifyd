/**
 * Wellbeing Journal rules (2026-12-08): the pure checks and shaping behind the diary, matching the `journal_entries`
 * table (`20261208_001_journal_entries`, `20261209_001_journal_page_layout`). An entry has a date and time, an optional
 * title, one category (with a free-text name for "other") and one scrapbook page: a lined notebook page holding movable
 * text boxes and stickers (scrapbook redesign, owner decision 2026-12-08). No scoring and no reading of the text:
 * entries are private and never go to Poof AI or the weekly summary.
 *
 * Page coordinates are in page widths, so a page looks the same at any size: `x`, `y` are the item's top-left corner
 * (0 to 1 across, 0 to PAGE_RATIO down), `scale` its size (1 = normal) and `rotation` its turn in radians.
 * Items are drawn in array order, so the last item is on top.
 */

export const JOURNAL_CATEGORIES = ['study', 'personal', 'family_friends', 'health', 'gratitude', 'other'] as const;
export type JournalCategory = (typeof JOURNAL_CATEGORIES)[number];

export const MAX_TITLE = 80;
export const MAX_BODY = 5000;
export const MAX_CATEGORY_LABEL = 30;

/** Page shape and limits. */
export const PAGE_RATIO = 1.4;
export const MIN_SCALE = 0.4;
export const MAX_SCALE = 2.5;
export const MAX_PAGE_STICKERS = 12;
export const MAX_TEXT_BOXES = 6;
/** One box may hold the whole entry, so older entries (up to MAX_BODY) open without losing text. */
export const MAX_TEXT_BOX = MAX_BODY;

/**
 * The bundled sticker artwork, by id (files in `assets/stickers/<id>.png`, 384 px, 256 colours). To add one, add its
 * file, its id here and its `require` in `components/mind/JournalSticker.tsx`. Functions that check ids take the list
 * of known ids as a last argument (default: this one) so the rules stay testable.
 */
export const STICKER_IDS = [
  'poof-happy', 'moon', 'love', 'star', 'rainbow', 'sunflower', 'ribbon', 'pingu', 'pencil', 'plane', 'motorcycle', 'nasi-lemak', 'teh-tarik',
] as const;
export type StickerId = (typeof STICKER_IDS)[number];

type ItemBase = { id: string; x: number; y: number; scale: number; rotation: number };
export type StickerItem = ItemBase & { kind: 'sticker'; sticker: string };
export type TextItem = ItemBase & { kind: 'text'; text: string };
export type PageItem = StickerItem | TextItem;
export type PageLayout = { v: 1; items: PageItem[] };
export type ItemPlacement = Partial<Pick<ItemBase, 'x' | 'y' | 'scale' | 'rotation'>>;

export type JournalEntry = {
  id: string;
  user_id: string;
  entry_at: string;
  title: string | null;
  body: string;
  category: JournalCategory;
  category_label: string | null;
  stickers: string[];
  layout: unknown;
  created_at: string;
  updated_at: string;
};

/** What the writing screen holds while the student works on the page. */
export type JournalDraft = {
  entryAt: Date;
  title: string;
  category: JournalCategory;
  categoryLabel: string;
  layout: PageLayout;
};

export type JournalErrors = Partial<Record<'body' | 'title' | 'categoryLabel' | 'entryAt', 'required' | 'tooLong' | 'invalid'>>;

export function isJournalCategory(value: unknown): value is JournalCategory {
  return typeof value === 'string' && (JOURNAL_CATEGORIES as readonly string[]).includes(value);
}

export function isStickerId(value: unknown, known: readonly string[] = STICKER_IDS): value is StickerId {
  return typeof value === 'string' && known.includes(value);
}

const finite = (value: unknown, fallback: number) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const round = (value: number) => Math.round(value * 10000) / 10000;

/** An angle in radians, wrapped into -π to π. */
export function normaliseAngle(angle: number): number {
  const turn = Math.PI * 2;
  const wrapped = (((angle + Math.PI) % turn) + turn) % turn - Math.PI;
  return wrapped === -Math.PI ? Math.PI : wrapped;
}

/** Keeps an item on the page (part of it always stays visible) with its size and turn inside the limits. */
export function clampItem<T extends PageItem>(item: T): T {
  return {
    ...item,
    x: round(clamp(finite(item.x, 0.1), -0.2, 0.95)),
    y: round(clamp(finite(item.y, 0.1), -0.1, PAGE_RATIO - 0.05)),
    scale: round(clamp(finite(item.scale, 1), MIN_SCALE, MAX_SCALE)),
    rotation: round(normaliseAngle(finite(item.rotation, 0))),
  };
}

export function emptyLayout(): PageLayout {
  return { v: 1, items: [] };
}

export const countStickers = (layout: PageLayout) => layout.items.filter((item) => item.kind === 'sticker').length;
export const countTextBoxes = (layout: PageLayout) => layout.items.filter((item) => item.kind === 'text').length;

/**
 * A saved or unknown value made safe to draw and save: unknown stickers, empty text and broken items are dropped, ids
 * are made unique, positions are kept on the page, and the sticker and text-box limits apply (first ones kept).
 */
export function sanitizeLayout(raw: unknown, known: readonly string[] = STICKER_IDS): PageLayout {
  const items: PageItem[] = [];
  const list = raw && typeof raw === 'object' && Array.isArray((raw as { items?: unknown }).items) ? (raw as { items: unknown[] }).items : [];
  const ids = new Set<string>();
  let stickers = 0;
  let texts = 0;
  list.forEach((value, index) => {
    if (!value || typeof value !== 'object') return;
    const item = value as Record<string, unknown>;
    let id = typeof item.id === 'string' && item.id.trim() && item.id.length <= 40 ? item.id : `item-${index}`;
    while (ids.has(id)) id = `${id}-${index}`;
    const base = { id, x: finite(item.x, 0.1), y: finite(item.y, 0.1), scale: finite(item.scale, 1), rotation: finite(item.rotation, 0) };
    if (item.kind === 'sticker' && isStickerId(item.sticker, known) && stickers < MAX_PAGE_STICKERS) {
      stickers += 1; ids.add(id);
      items.push(clampItem({ ...base, kind: 'sticker', sticker: item.sticker }));
    } else if (item.kind === 'text' && typeof item.text === 'string' && item.text.trim() && texts < MAX_TEXT_BOXES) {
      texts += 1; ids.add(id);
      items.push(clampItem({ ...base, kind: 'text', text: item.text.slice(0, MAX_TEXT_BOX) }));
    }
  });
  return { v: 1, items };
}

/** The page's writing in reading order (top to bottom, then left to right); saved as `body` for the list preview. */
export function pageText(layout: PageLayout): string {
  return layout.items
    .filter((item): item is TextItem => item.kind === 'text')
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map((item) => item.text.trim())
    .filter(Boolean)
    .join('\n\n');
}

/** Where new stickers land, in turn, so they do not pile up (in page widths). */
const STICKER_SPOTS: readonly [number, number][] = [[0.36, 0.5], [0.08, 0.85], [0.62, 0.85], [0.62, 0.3], [0.08, 0.5], [0.36, 1.05]];

/** Adds a sticker on top at the next free-looking spot; ignored when unknown or full. */
export function addSticker(layout: PageLayout, sticker: string, id: string, known: readonly string[] = STICKER_IDS): PageLayout {
  const count = countStickers(layout);
  if (!isStickerId(sticker, known) || count >= MAX_PAGE_STICKERS) return layout;
  const [x, y] = STICKER_SPOTS[count % STICKER_SPOTS.length];
  const nudge = Math.floor(count / STICKER_SPOTS.length) * 0.04;
  return { v: 1, items: [...layout.items, clampItem({ id, kind: 'sticker', sticker, x: x + nudge, y: y + nudge, scale: 1, rotation: 0 })] };
}

/** Adds a text box on top, near the top-left (each new one lower); ignored when blank or full. */
export function addTextBox(layout: PageLayout, text: string, id: string): PageLayout {
  if (!text.trim() || countTextBoxes(layout) >= MAX_TEXT_BOXES) return layout;
  const below = countTextBoxes(layout);
  return { v: 1, items: [...layout.items, clampItem({ id, kind: 'text', text: text.slice(0, MAX_TEXT_BOX), x: 0.1, y: 0.06 + below * 0.21, scale: 1, rotation: 0 })] };
}

/** Moves, resizes or turns one item, kept on the page. */
export function placeItem(layout: PageLayout, id: string, placement: ItemPlacement): PageLayout {
  return { v: 1, items: layout.items.map((item) => (item.id === id ? clampItem({ ...item, ...placement }) : item)) };
}

/** New writing for one text box; blank text removes the box. */
export function setItemText(layout: PageLayout, id: string, text: string): PageLayout {
  if (!text.trim()) return removeItem(layout, id);
  return { v: 1, items: layout.items.map((item) => (item.id === id && item.kind === 'text' ? { ...item, text: text.slice(0, MAX_TEXT_BOX) } : item)) };
}

export function removeItem(layout: PageLayout, id: string): PageLayout {
  return { v: 1, items: layout.items.filter((item) => item.id !== id) };
}

export function bringToFront(layout: PageLayout, id: string): PageLayout {
  const item = layout.items.find((candidate) => candidate.id === id);
  return item ? { v: 1, items: [...layout.items.filter((candidate) => candidate.id !== id), item] } : layout;
}

/** An empty draft for a new entry, dated now, in the Personal category, with a blank page. */
export function emptyDraft(now = new Date()): JournalDraft {
  return { entryAt: now, title: '', category: 'personal', categoryLabel: '', layout: emptyLayout() };
}

/** The page needs some writing; the name for "other" is required when the category is "other". Lengths match the table. */
export function validateDraft(draft: JournalDraft): JournalErrors {
  const errors: JournalErrors = {};
  const body = pageText(draft.layout);
  if (!body) errors.body = 'required';
  else if (body.length > MAX_BODY) errors.body = 'tooLong';
  if (draft.title.trim().length > MAX_TITLE) errors.title = 'tooLong';
  if (draft.category === 'other') {
    const label = draft.categoryLabel.trim();
    if (!label) errors.categoryLabel = 'required';
    else if (label.length > MAX_CATEGORY_LABEL) errors.categoryLabel = 'tooLong';
  }
  if (Number.isNaN(draft.entryAt.getTime())) errors.entryAt = 'invalid';
  return errors;
}

export type JournalRow = {
  entry_at: string;
  title: string | null;
  body: string;
  category: JournalCategory;
  category_label: string | null;
  stickers: string[];
  layout: PageLayout;
};

/** The row to save: the cleaned page, its writing as `body`, the stickers it uses (unique), the name only for "other". */
export function toRow(draft: JournalDraft, known: readonly string[] = STICKER_IDS): JournalRow {
  const layout = sanitizeLayout(draft.layout, known);
  const stickers = [...new Set(layout.items.flatMap((item) => (item.kind === 'sticker' ? [item.sticker] : [])))];
  const title = draft.title.trim();
  return {
    entry_at: draft.entryAt.toISOString(),
    title: title || null,
    body: pageText(layout),
    category: draft.category,
    category_label: draft.category === 'other' ? draft.categoryLabel.trim() : null,
    stickers,
    layout,
  };
}

/**
 * The page of a saved entry. Entries from before the scrapbook (no layout) open with their text as one box at the
 * top and their stickers along the bottom, so nothing is lost.
 */
export function layoutFromEntry(entry: Pick<JournalEntry, 'body' | 'stickers'> & { layout?: unknown }, known: readonly string[] = STICKER_IDS): PageLayout {
  const saved = sanitizeLayout(entry.layout, known);
  if (saved.items.length) return saved;
  const items: PageItem[] = [];
  if (entry.body.trim()) items.push(clampItem({ id: 'text-1', kind: 'text', text: entry.body.slice(0, MAX_TEXT_BOX), x: 0.1, y: 0.06, scale: 1, rotation: 0 }));
  (entry.stickers ?? []).filter((id) => isStickerId(id, known)).slice(0, MAX_PAGE_STICKERS).forEach((sticker, index) => {
    items.push(clampItem({ id: `sticker-${index + 1}`, kind: 'sticker', sticker, x: 0.08 + (index % 3) * 0.3, y: PAGE_RATIO - 0.36, scale: 1, rotation: 0 }));
  });
  return { v: 1, items };
}

/** A saved entry back into a draft for editing. Unknown categories fall back to "other" so nothing is lost. */
export function draftFromEntry(entry: Pick<JournalEntry, 'entry_at' | 'title' | 'body' | 'category' | 'category_label' | 'stickers'> & { layout?: unknown }): JournalDraft {
  const known = isJournalCategory(entry.category);
  return {
    entryAt: new Date(entry.entry_at),
    title: entry.title ?? '',
    category: known ? entry.category : 'other',
    categoryLabel: known ? entry.category_label ?? '' : String(entry.category),
    layout: layoutFromEntry(entry),
  };
}

/** What to show for an entry's category: one of the fixed names (translated by key) or the student's own words. */
export function categoryDisplay(entry: Pick<JournalEntry, 'category' | 'category_label'>): { kind: 'preset'; category: Exclude<JournalCategory, 'other'> } | { kind: 'custom'; text: string } {
  if (entry.category !== 'other' && isJournalCategory(entry.category)) return { kind: 'preset', category: entry.category };
  return { kind: 'custom', text: entry.category_label?.trim() || '' };
}

/** Newest entry first; invalid times last. */
export function sortNewestFirst<T extends { entry_at: string }>(entries: readonly T[]): T[] {
  const time = (entry: T) => { const value = new Date(entry.entry_at).getTime(); return Number.isNaN(value) ? -Infinity : value; };
  return [...entries].sort((a, b) => time(b) - time(a));
}

/** Entries of one category, or all of them when no category is chosen. "other" matches every free-text name. */
export function filterByCategory<T extends { category: string }>(entries: readonly T[], category: JournalCategory | null): T[] {
  return category ? entries.filter((entry) => entry.category === category) : [...entries];
}

/** The first non-empty line of an entry, shortened for a list row. */
export function bodyPreview(body: string, max = 90): string {
  const line = body.split(/\r?\n/).map((part) => part.trim()).find(Boolean) ?? '';
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
}
