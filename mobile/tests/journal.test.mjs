import assert from 'node:assert/strict';
import test from 'node:test';

import {
  addSticker,
  addTextBox,
  bodyPreview,
  bringToFront,
  categoryDisplay,
  clampItem,
  draftFromEntry,
  emptyDraft,
  emptyLayout,
  filterByCategory,
  layoutFromEntry,
  MAX_BODY,
  MAX_PAGE_STICKERS,
  MAX_TEXT_BOX,
  MAX_TEXT_BOXES,
  MAX_TITLE,
  MAX_CATEGORY_LABEL,
  normaliseAngle,
  pageText,
  placeItem,
  removeItem,
  sanitizeLayout,
  setItemText,
  sortNewestFirst,
  toRow,
  validateDraft,
} from '../lib/journal.ts';

const KNOWN = ['poof-happy', 'moon', 'love', 'star'];
const sticker = (id, stickerId = 'poof-happy', placement = {}) => ({ id, kind: 'sticker', sticker: stickerId, x: 0.1, y: 0.1, scale: 1, rotation: 0, ...placement });
const textBox = (id, text, placement = {}) => ({ id, kind: 'text', text, x: 0.1, y: 0.1, scale: 1, rotation: 0, ...placement });

test('sanitizeLayout drops unknown, blank, and broken items; makes ids unique and enforces page limits', () => {
  const rawItems = [
    sticker('same', 'poof-happy'),
    sticker('same', 'moon'),
    sticker('unknown', 'not-bundled'),
    textBox('blank', '  \n '),
    null,
    { id: 'broken', kind: 'text', text: 42 },
    { id: 'bad-kind', kind: 'image', src: 'x' },
    ...Array.from({ length: MAX_PAGE_STICKERS + 1 }, (_, i) => sticker(`s${i}`, 'love')),
    ...Array.from({ length: MAX_TEXT_BOXES + 1 }, (_, i) => textBox(`t${i}`, `text ${i}`)),
  ];
  const layout = sanitizeLayout({ v: 99, items: rawItems }, KNOWN);
  assert.equal(layout.v, 1);
  assert.equal(layout.items.filter((item) => item.kind === 'sticker').length, MAX_PAGE_STICKERS);
  assert.equal(layout.items.filter((item) => item.kind === 'text').length, MAX_TEXT_BOXES);
  assert.equal(new Set(layout.items.map((item) => item.id)).size, layout.items.length);
  assert.deepEqual(layout.items.slice(0, 2).map((item) => item.id), ['same', 'same-1']);
  assert.equal(layout.items.some((item) => item.id === 'unknown' || item.id === 'blank' || item.id === 'broken' || item.id === 'bad-kind'), false);
  assert.deepEqual(sanitizeLayout({ items: 'not an array' }), emptyLayout());
});

test('sanitizeLayout clamps positions, scale, rotation, and text length', () => {
  const layout = sanitizeLayout({ items: [
    sticker('low', 'poof-happy', { x: -50, y: -50, scale: 0, rotation: 5 * Math.PI }),
    sticker('high', 'moon', { x: 50, y: 50, scale: 50, rotation: -5 * Math.PI }),
    textBox('long', 'x'.repeat(MAX_TEXT_BOX + 3)),
  ] }, KNOWN);
  assert.deepEqual(layout.items[0], sticker('low', 'poof-happy', { x: -0.2, y: -0.1, scale: 0.4, rotation: 3.1416 }));
  assert.deepEqual(layout.items[1], sticker('high', 'moon', { x: 0.95, y: 1.35, scale: 2.5, rotation: 3.1416 }));
  assert.equal(layout.items[2].kind, 'text');
  if (layout.items[2].kind === 'text') assert.equal(layout.items[2].text.length, MAX_TEXT_BOX);
});

test('clampItem bounds every transform and substitutes defaults for non-finite numbers', () => {
  assert.deepEqual(clampItem(textBox('item', 'words', { x: Number.NaN, y: Number.POSITIVE_INFINITY, scale: Number.NaN, rotation: Number.NaN })),
    textBox('item', 'words', { x: 0.1, y: 0.1, scale: 1, rotation: 0 }));
  assert.deepEqual(clampItem(sticker('item', 'moon', { x: -1, y: 2, scale: 0.1, rotation: 9 })),
    sticker('item', 'moon', { x: -0.2, y: 1.35, scale: 0.4, rotation: 2.7168 }));
});

test('normaliseAngle wraps radians into the range around zero', () => {
  assert.equal(normaliseAngle(0), 0);
  assert.equal(normaliseAngle(5 * Math.PI / 2), Math.PI / 2);
  assert.equal(normaliseAngle(-5 * Math.PI / 2), -Math.PI / 2);
  assert.equal(normaliseAngle(-Math.PI), Math.PI);
  assert.equal(normaliseAngle(3 * Math.PI), Math.PI);
});

test('pageText reads top to bottom then left to right, skipping blank boxes', () => {
  const layout = { v: 1, items: [
    textBox('right', ' Right ', { x: 0.8, y: 0.4 }),
    sticker('deco'),
    textBox('lower', 'Lower', { x: 0, y: 0.8 }),
    textBox('blank', '   ', { x: 0, y: 0.1 }),
    textBox('left', ' Left ', { x: 0.1, y: 0.4 }),
    textBox('upper', 'Upper', { x: 0.9, y: 0.2 }),
  ] };
  assert.equal(pageText(layout), 'Upper\n\nLeft\n\nRight\n\nLower');
});

test('addSticker validates ids and enforces the sticker limit', () => {
  const empty = emptyLayout();
  assert.deepEqual(addSticker(empty, 'poof-happy', 'one'), { v: 1, items: [sticker('one', 'poof-happy', { x: 0.36, y: 0.5 })] });
  assert.equal(addSticker(empty, 'nope', 'unknown'), empty);
  const full = { v: 1, items: Array.from({ length: MAX_PAGE_STICKERS }, (_, i) => sticker(`s${i}`, 'moon')) };
  assert.equal(addSticker(full, 'love', 'extra', KNOWN), full);
  assert.equal(addSticker(empty, 'love', 'custom', KNOWN).items.length, 1);
});

test('addSticker places consecutive stickers at different spots', () => {
  const first = addSticker(emptyLayout(), 'poof-happy', 'one');
  const second = addSticker(first, 'moon', 'two');
  const third = addSticker(second, 'love', 'three', KNOWN);
  const positions = third.items.map(({ x, y }) => [x, y]);
  assert.equal(new Set(positions.map(([x, y]) => `${x},${y}`)).size, 3);
});

test('addTextBox ignores blank text, caps text length and box count', () => {
  const empty = emptyLayout();
  assert.equal(addTextBox(empty, '  \n', 'blank'), empty);
  const long = addTextBox(empty, 'x'.repeat(MAX_TEXT_BOX + 1), 'long');
  assert.equal(long.items[0].kind, 'text');
  if (long.items[0].kind === 'text') assert.equal(long.items[0].text.length, MAX_TEXT_BOX);
  const full = { v: 1, items: Array.from({ length: MAX_TEXT_BOXES }, (_, i) => textBox(`t${i}`, `text ${i}`)) };
  assert.equal(addTextBox(full, 'extra', 'extra'), full);
  assert.equal(addTextBox(empty, 'first', 'first').items.length, 1);
});

test('placeItem moves, scales, and rotates one item while leaving others unchanged', () => {
  const start = { v: 1, items: [textBox('text', 'words'), sticker('sticker', 'moon')] };
  const moved = placeItem(start, 'text', { x: 0.7, y: 1.3, scale: 2, rotation: Math.PI / 3 });
  assert.deepEqual(moved.items[0], textBox('text', 'words', { x: 0.7, y: 1.3, scale: 2, rotation: 1.0472 }));
  assert.deepEqual(moved.items[1], start.items[1]);
  assert.deepEqual(placeItem(start, 'missing', { x: 0.5 }), start);
});

test('setItemText updates text and removes a box when the new text is blank', () => {
  const start = { v: 1, items: [textBox('a', 'old'), sticker('s')] };
  assert.deepEqual(setItemText(start, 'a', 'new text').items[0], textBox('a', 'new text'));
  assert.deepEqual(setItemText(start, 'a', '  ').items, [start.items[1]]);
  assert.deepEqual(setItemText(start, 's', 'ignored'), start);
  assert.equal(setItemText(start, 'a', 'x'.repeat(MAX_TEXT_BOX + 2)).items[0].kind, 'text');
  const capped = setItemText(start, 'a', 'x'.repeat(MAX_TEXT_BOX + 2)).items[0];
  if (capped.kind === 'text') assert.equal(capped.text.length, MAX_TEXT_BOX);
});

test('removeItem deletes only the requested item', () => {
  const start = { v: 1, items: [textBox('a', 'words'), sticker('b')] };
  assert.deepEqual(removeItem(start, 'a'), { v: 1, items: [start.items[1]] });
  assert.deepEqual(removeItem(start, 'missing'), start);
});

test('bringToFront raises an item to the end of draw order', () => {
  const start = { v: 1, items: [textBox('a', 'one'), sticker('b'), textBox('c', 'three')] };
  assert.deepEqual(bringToFront(start, 'a').items.map((item) => item.id), ['b', 'c', 'a']);
  assert.deepEqual(bringToFront(start, 'missing'), start);
});

test('validateDraft requires page writing and enforces the page-text body limit', () => {
  const blank = { ...emptyDraft(), layout: { v: 1, items: [textBox('blank', '  ')] } };
  assert.deepEqual(validateDraft(blank), { body: 'required' });
  const allowed = { ...emptyDraft(), layout: { v: 1, items: [textBox('a', 'x'.repeat(2000)), textBox('b', 'y'.repeat(2000), { y: 0.3 }), textBox('c', 'z'.repeat(996), { y: 0.6 })] } };
  assert.equal(pageText(allowed.layout).length, MAX_BODY);
  assert.deepEqual(validateDraft(allowed), {});
  const tooLong = { ...allowed, layout: { ...allowed.layout, items: [...allowed.layout.items.slice(0, 2), textBox('c', 'z'.repeat(997), { y: 0.6 })] } };
  assert.equal(pageText(tooLong.layout).length, MAX_BODY + 1);
  assert.deepEqual(validateDraft(tooLong), { body: 'tooLong' });
});

test('validateDraft enforces title, Other name, and valid date rules', () => {
  assert.deepEqual(validateDraft({ ...emptyDraft(), layout: { v: 1, items: [textBox('a', 'words')] }, title: 't'.repeat(MAX_TITLE) }), {});
  assert.deepEqual(validateDraft({ ...emptyDraft(), layout: { v: 1, items: [textBox('a', 'words')] }, title: 't'.repeat(MAX_TITLE + 1) }), { title: 'tooLong' });
  assert.deepEqual(validateDraft({ ...emptyDraft(), layout: { v: 1, items: [textBox('a', 'words')] }, category: 'other', categoryLabel: '  ' }), { categoryLabel: 'required' });
  assert.deepEqual(validateDraft({ ...emptyDraft(), layout: { v: 1, items: [textBox('a', 'words')] }, category: 'other', categoryLabel: 'n'.repeat(MAX_CATEGORY_LABEL) }), {});
  assert.deepEqual(validateDraft({ ...emptyDraft(), entryAt: new Date(Number.NaN) }), { body: 'required', entryAt: 'invalid' });
});

test('toRow saves the cleaned layout, ordered body text, and unique sticker ids', () => {
  const layout = { v: 1, items: [
    textBox('later', ' Later ', { x: 0.2, y: 0.4 }),
    sticker('sticker1', 'poof-happy'),
    textBox('earlier', ' Earlier ', { x: 0.2, y: 0.1 }),
    sticker('sticker2', 'poof-happy'),
    sticker('unknown', 'not-known'),
  ] };
  const draft = { ...emptyDraft(new Date('2026-12-08T12:00:00.000Z')), title: '  A title  ', category: 'other', categoryLabel: '  Club  ', layout };
  const row = toRow(draft, KNOWN);
  assert.deepEqual(row, {
    entry_at: '2026-12-08T12:00:00.000Z', title: 'A title', body: 'Earlier\n\nLater', category: 'other', category_label: 'Club',
    stickers: ['poof-happy'],
    layout: { v: 1, items: [layout.items[0], layout.items[1], layout.items[2], layout.items[3]] },
  });
  assert.equal(toRow({ ...draft, title: '  ', category: 'study' }, KNOWN).title, null);
  assert.equal(toRow({ ...draft, category: 'study', categoryLabel: 'unused' }, KNOWN).category_label, null);
});

test('layoutFromEntry uses a saved page and restores legacy body and stickers when layout is absent', () => {
  const saved = { v: 1, items: [textBox('saved-text', 'Page text'), sticker('saved-sticker', 'moon')] };
  const entry = { body: 'legacy body', stickers: ['poof-happy'], layout: saved };
  assert.deepEqual(layoutFromEntry(entry), saved);
  const legacy = layoutFromEntry({ body: '  Legacy writing  ', stickers: ['moon', 'bad', 'poof-happy'] });
  assert.equal(legacy.items.length, 3);
  assert.deepEqual(legacy.items[0], textBox('text-1', '  Legacy writing  ', { x: 0.1, y: 0.06 }));
  assert.deepEqual(legacy.items.slice(1).map((item) => item.kind === 'sticker' ? item.sticker : ''), ['moon', 'poof-happy']);
  assert.equal(layoutFromEntry({ body: '  ', stickers: [] }).items.length, 0);
  const longLegacy = layoutFromEntry({ body: 'x'.repeat(4000), stickers: [] });
  assert.equal(longLegacy.items[0].kind, 'text');
  if (longLegacy.items[0].kind === 'text') assert.equal(longLegacy.items[0].text.length, 4000);
});

test('draftFromEntry round-trips a saved scrapbook and falls back for unknown categories', () => {
  const draft = { ...emptyDraft(new Date('2026-12-08T09:30:00.000Z')), title: 'Title', category: 'other', categoryLabel: 'Club', layout: { v: 1, items: [textBox('a', 'Words'), sticker('b', 'moon')] } };
  const row = toRow(draft);
  const entry = { ...row, id: 'entry-1', user_id: 'user-1', created_at: '2026-12-08T10:00:00.000Z', updated_at: '2026-12-08T10:00:00.000Z' };
  const restored = draftFromEntry(entry);
  assert.equal(restored.entryAt.toISOString(), draft.entryAt.toISOString());
  assert.equal(restored.title, draft.title);
  assert.equal(restored.category, draft.category);
  assert.equal(restored.categoryLabel, draft.categoryLabel);
  assert.deepEqual(restored.layout, draft.layout);
  const unknown = draftFromEntry({ ...entry, category: 'legacy-category', category_label: null });
  assert.equal(unknown.category, 'other');
  assert.equal(unknown.categoryLabel, 'legacy-category');
});

test('categoryDisplay returns translated preset keys or the custom label', () => {
  assert.deepEqual(categoryDisplay({ category: 'family_friends', category_label: null }), { kind: 'preset', category: 'family_friends' });
  assert.deepEqual(categoryDisplay({ category: 'other', category_label: '  My topic  ' }), { kind: 'custom', text: 'My topic' });
  assert.deepEqual(categoryDisplay({ category: 'unknown', category_label: null }), { kind: 'custom', text: '' });
});

test('sortNewestFirst orders valid dates newest first and puts invalid times last', () => {
  const entries = [{ id: 'old', entry_at: '2026-01-01T00:00:00Z' }, { id: 'invalid', entry_at: 'bad date' }, { id: 'new', entry_at: '2026-12-08T00:00:00Z' }];
  assert.deepEqual(sortNewestFirst(entries).map((entry) => entry.id), ['new', 'old', 'invalid']);
  assert.deepEqual(entries.map((entry) => entry.id), ['old', 'invalid', 'new']);
});

test('filterByCategory returns matching entries or a copy of all entries', () => {
  const entries = [{ id: 'a', category: 'other' }, { id: 'b', category: 'study' }, { id: 'c', category: 'other' }];
  assert.deepEqual(filterByCategory(entries, 'other').map((entry) => entry.id), ['a', 'c']);
  assert.deepEqual(filterByCategory(entries, 'study').map((entry) => entry.id), ['b']);
  assert.deepEqual(filterByCategory(entries, null), entries);
  assert.notEqual(filterByCategory(entries, null), entries);
});

test('bodyPreview uses the first non-empty trimmed line and adds an ellipsis over max', () => {
  assert.equal(bodyPreview('\n  First line  \nsecond line'), 'First line');
  assert.equal(bodyPreview('   \n\t'), '');
  assert.equal(bodyPreview('abcdefgh', 5), 'abcd…');
  assert.equal(bodyPreview('short', 5), 'short');
});
