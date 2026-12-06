import assert from 'node:assert/strict';
import test from 'node:test';

import { BREATH_PATTERNS, LEAD_IN_MS, breathStep, cycleMs, formatTimeLeft, isBreathLength, patternById, sessionCycles, sessionMs } from '../lib/breathing.ts';

const calm = patternById('calm');
const box = patternById('box');
const deep = patternById('deep');

test('three patterns with pauses between breaths', () => {
  assert.deepEqual(BREATH_PATTERNS.map((pattern) => pattern.id), ['calm', 'box', 'deep']);
  assert.equal(cycleMs(calm), 14000);
  assert.equal(cycleMs(box), 16000);
  assert.equal(cycleMs(deep), 19000);
  assert.equal(patternById('nope'), calm);
  assert.equal(isBreathLength(3), true);
  assert.equal(isBreathLength(2), false);
});

test('lengths round to whole cycles, never zero', () => {
  assert.equal(sessionCycles(calm, 1), 4); // 56 s
  assert.equal(sessionCycles(box, 1), 4); // 64 s
  assert.equal(sessionCycles(deep, 1), 3); // 57 s
  assert.equal(sessionCycles(calm, 5), 21);
  assert.equal(sessionMs(calm, 3), 13 * 14000);
});

test('a 3 s lead-in comes first', () => {
  assert.deepEqual(breathStep(0, calm, 1), { done: false, lead: true, secondsLeft: 3 });
  assert.deepEqual(breathStep(2999, calm, 1), { done: false, lead: true, secondsLeft: 1 });
  assert.equal(breathStep(LEAD_IN_MS, calm, 1).phase, 'in');
});

test('calm runs in 4, hold 2, out 6, rest 2, counting up', () => {
  const at = (seconds) => breathStep(LEAD_IN_MS + seconds * 1000, calm, 1);
  assert.equal(at(0).count, 1);
  assert.equal(at(3.9).count, 4);
  assert.equal(at(4).phase, 'holdIn');
  assert.equal(at(4).count, 1);
  assert.equal(at(6).phase, 'out');
  assert.equal(at(11.5).count, 6);
  assert.equal(at(12).phase, 'holdOut');
  assert.equal(at(14).phase, 'in');
  assert.equal(at(14).cycle, 1);
});

test('deep has no rest after breathing out', () => {
  const at = (seconds) => breathStep(LEAD_IN_MS + seconds * 1000, deep, 1);
  assert.equal(at(4).phase, 'holdIn');
  assert.equal(at(11).phase, 'out');
  assert.equal(at(19).phase, 'in');
});

test('progress and the end of the session', () => {
  const total = sessionMs(calm, 1);
  const half = breathStep(LEAD_IN_MS + total / 2, calm, 1);
  assert.equal(half.sessionProgress, 0.5);
  assert.equal(half.sessionLeftMs, total / 2);
  assert.equal(breathStep(LEAD_IN_MS + total - 1, calm, 1).done, false);
  assert.deepEqual(breathStep(LEAD_IN_MS + total, calm, 1), { done: true });
});

test('a backwards clock or bad input counts as the start', () => {
  assert.deepEqual(breathStep(-5000), breathStep(0));
  assert.deepEqual(breathStep(Number.NaN), breathStep(0));
});

test('time left reads m:ss and rounds up', () => {
  assert.equal(formatTimeLeft(160000), '2:40');
  assert.equal(formatTimeLeft(500), '0:01');
  assert.equal(formatTimeLeft(0), '0:00');
});

test('saved choices parse field by field, with safe defaults', async () => {
  const { parseBreathingPrefs } = await import('../lib/breathing.ts');
  assert.deepEqual(parseBreathingPrefs(null), { pattern: 'calm', length: 1, haptics: true });
  assert.deepEqual(parseBreathingPrefs('{"pattern":"box","length":5,"haptics":false}'), { pattern: 'box', length: 5, haptics: false });
  assert.deepEqual(parseBreathingPrefs('{"pattern":"x","length":2,"haptics":"no"}'), { pattern: 'calm', length: 1, haptics: true });
  assert.deepEqual(parseBreathingPrefs('not json'), { pattern: 'calm', length: 1, haptics: true });
});
