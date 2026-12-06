import assert from 'node:assert/strict';
import test from 'node:test';

import { daysCheckedIn, groupByLocalDay, levelFromAverage, notePreview, weekdayNumber } from '../lib/wellbeingOverview.ts';

test('an average becomes the nearest level, within 1 to 5', () => {
  assert.equal(levelFromAverage(3.4), 3);
  assert.equal(levelFromAverage(3.5), 4);
  assert.equal(levelFromAverage(1), 1);
  assert.equal(levelFromAverage(0.2), 1);
  assert.equal(levelFromAverage(5.4), 5);
});

test('days with a check-in are counted once each', () => {
  assert.equal(daysCheckedIn({ days: [{ count: 0 }, { count: 2 }, { count: 1 }, { count: 0 }] }), 2);
});

test('weekday numbers run Monday 1 to Sunday 7', () => {
  assert.equal(weekdayNumber(new Date(2026, 11, 7)), 1); // Monday
  assert.equal(weekdayNumber(new Date(2026, 11, 13)), 7); // Sunday
});

test('rows group by local day in order, with today and yesterday marked', () => {
  const now = new Date(2026, 11, 7, 20, 0);
  const rows = [
    { id: 'a', recorded_at: new Date(2026, 11, 7, 9, 0).toISOString() },
    { id: 'b', recorded_at: new Date(2026, 11, 7, 8, 0).toISOString() },
    { id: 'c', recorded_at: new Date(2026, 11, 6, 23, 30).toISOString() },
    { id: 'd', recorded_at: new Date(2026, 11, 3, 12, 0).toISOString() },
    { id: 'x', recorded_at: 'not a date' },
  ];
  const groups = groupByLocalDay(rows, now);
  assert.deepEqual(groups.map((group) => [group.relative, group.rows.map((row) => row.id)]), [['today', ['a', 'b']], ['yesterday', ['c']], [null, ['d']]]);
  assert.equal(groups[2].date.getDate(), 3);
});

test('a note preview is its first non-empty line', () => {
  assert.equal(notePreview('\n  Long day  \nsecond'), 'Long day');
  assert.equal(notePreview('   '), null);
  assert.equal(notePreview(null), null);
});
