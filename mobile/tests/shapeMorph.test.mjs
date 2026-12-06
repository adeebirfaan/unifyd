import assert from 'node:assert/strict';
import test from 'node:test';

import { blendOutlines, dotAt, easeInOut, mixColour, morphOutline, outlinePath } from '../lib/shapeMorph.ts';
import { BLOB_OUTLINE, LOGO_DOT, LOGO_OUTLINE, POOF_DOT, POOF_OUTLINE } from '../components/welcome/poofMorphShapes.ts';

test('the traced outlines have matching point counts', () => {
  assert.equal(LOGO_OUTLINE.length, POOF_OUTLINE.length);
  assert.equal(BLOB_OUTLINE.length, POOF_OUTLINE.length);
  assert.ok(POOF_OUTLINE.length >= 200 && POOF_OUTLINE.length % 2 === 0);
  for (const dot of [LOGO_DOT, POOF_DOT]) assert.ok(dot.r > 0);
});

test('the morph starts exactly on the logo, passes the blob, and ends exactly on Poof', () => {
  assert.deepEqual(morphOutline(LOGO_OUTLINE, BLOB_OUTLINE, POOF_OUTLINE, 0), [...LOGO_OUTLINE]);
  assert.deepEqual(morphOutline(LOGO_OUTLINE, BLOB_OUTLINE, POOF_OUTLINE, 0.45), [...BLOB_OUTLINE]);
  assert.deepEqual(morphOutline(LOGO_OUTLINE, BLOB_OUTLINE, POOF_OUTLINE, 1), [...POOF_OUTLINE]);
  assert.deepEqual(morphOutline(LOGO_OUTLINE, BLOB_OUTLINE, POOF_OUTLINE, 7), [...POOF_OUTLINE]);
});

test('blending is point by point and refuses outlines of different lengths', () => {
  assert.deepEqual(blendOutlines([0, 0, 10, 10], [10, 20, 30, 40], 0.5), [5, 10, 20, 25]);
  assert.throws(() => blendOutlines([0, 0], [0, 0, 1, 1], 0.5));
});

test('easing is smooth and fixed at both ends', () => {
  assert.equal(easeInOut(0), 0); assert.equal(easeInOut(1), 1); assert.equal(easeInOut(0.5), 0.5);
  assert.ok(easeInOut(0.1) < 0.1 && easeInOut(0.9) > 0.9);
});

test('the path is one closed curve with a curve per point', () => {
  const d = outlinePath([0, 0, 10, 0, 10, 10, 0, 10]);
  assert.ok(d.startsWith('M0.0,5.0Q0.0,0.0 5.0,0.0'));
  assert.equal((d.match(/Q/g) ?? []).length, 4);
  assert.ok(d.endsWith('Z'));
  assert.equal(outlinePath([0, 0, 1, 1]), '');
});

test('colours blend in RGB and the dot glides with an arc', () => {
  assert.equal(mixColour('#FFFFFF', '#04BCFC', 0), '#FFFFFF');
  assert.equal(mixColour('#FFFFFF', '#04BCFC', 1), '#04BCFC');
  assert.equal(mixColour('#000000', '#FEFEFE', 0.5), '#7F7F7F');
  const from = { cx: 0, cy: 100, r: 4 }; const to = { cx: 100, cy: 100, r: 8 };
  assert.deepEqual(dotAt(from, to, 0), from);
  assert.deepEqual(dotAt(from, to, 1), { cx: 100, cy: 100, r: 8 });
  assert.ok(dotAt(from, to, 0.5).cy < 100);
});
