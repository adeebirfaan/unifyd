import assert from 'node:assert/strict';
import test from 'node:test';

import { CARD_SHADES, DEFAULT_CARD_SHADES, parseCardShades } from '../lib/cardShades.ts';

test('a stored choice is applied per card', () => {
  assert.deepEqual(parseCardShades(JSON.stringify({ money: 'ocean', studies: 'slate', wellbeing: 'midnight' })),
    { money: 'ocean', studies: 'slate', wellbeing: 'midnight' });
});

test('missing, unknown, or malformed values fall back to each card default', () => {
  assert.deepEqual(parseCardShades(null), DEFAULT_CARD_SHADES);
  assert.deepEqual(parseCardShades('not json'), DEFAULT_CARD_SHADES);
  assert.deepEqual(parseCardShades('["ocean"]'), DEFAULT_CARD_SHADES);
  assert.deepEqual(parseCardShades(JSON.stringify({ money: 'ocean', studies: 'neon-pink', wellbeing: 'toString' })),
    { ...DEFAULT_CARD_SHADES, money: 'ocean' });
});

test('old shade choices (before the blue-only revamp) fall back to the defaults', () => {
  assert.deepEqual(parseCardShades(JSON.stringify({ money: 'emerald', studies: 'topaz', wellbeing: 'amethyst' })), DEFAULT_CARD_SHADES);
});

test('every shade is a blue that keeps white card text readable (at least 4.5:1)', () => {
  const linear = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  for (const [name, hex] of Object.entries(CARD_SHADES)) {
    const [r, g, b] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255);
    assert.ok(b > r && b > g, `${name} is not a blue`);
    const luminance = 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
    const contrast = 1.05 / (luminance + 0.05);
    assert.ok(contrast >= 4.5, `${name} gives white text only ${contrast.toFixed(2)}:1`);
  }
});
