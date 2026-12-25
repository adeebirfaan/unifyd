import assert from 'node:assert/strict';
import test from 'node:test';

import {
  activeDays, currentStreak, dayKey, longestStreak, longestStreakBefore, milestoneKey, milestoneToCelebrate, nextMilestone, shiftMonth, streakMonth, weekStrip,
} from '../lib/streaks.ts';

// Tests run with TZ=Asia/Kuala_Lumpur; "today" is Sun 6 Dec 2026, 10:00 local.
const today = new Date(2026, 11, 6, 10, 0);
const day = (d, m = 11, h = 12) => new Date(2026, m, d, h, 0).toISOString();
const set = (...keys) => new Set(keys);

test('activity is grouped by local day, so 23:30 and 00:30 are two days, and unreadable values are skipped', () => {
  const days = activeDays([new Date(2026, 11, 5, 23, 30).toISOString(), new Date(2026, 11, 6, 0, 30).toISOString(), day(6), null, 'nope']);
  assert.deepEqual([...days].sort(), ['2026-12-05', '2026-12-06']);
});

test('the current streak counts back from today, or from yesterday while today has nothing yet', () => {
  assert.deepEqual(currentStreak(set('2026-12-04', '2026-12-05', '2026-12-06'), today), { days: 3, includesToday: true });
  assert.deepEqual(currentStreak(set('2026-12-04', '2026-12-05'), today), { days: 2, includesToday: false });
  assert.deepEqual(currentStreak(set('2026-12-03', '2026-12-04'), today), { days: 0, includesToday: false });
  assert.deepEqual(currentStreak(set(), today), { days: 0, includesToday: false });
});

test('a streak crosses months and years', () => {
  const days = set('2025-12-31', '2026-01-01', '2026-01-02');
  assert.deepEqual(currentStreak(days, new Date(2026, 0, 2, 9)), { days: 3, includesToday: true });
  assert.equal(longestStreak(set('2026-11-29', '2026-11-30', '2026-12-01', '2026-12-05', '2026-12-06')), 3);
  assert.equal(longestStreak(set()), 0);
});

test('the week strip runs Monday to Sunday with today marked and later days as future', () => {
  const strip = weekStrip(set('2026-11-30', '2026-12-02'), new Date(2026, 11, 3, 9));
  assert.deepEqual(strip.map((cell) => cell.date), ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
  assert.deepEqual(strip.map((cell) => cell.active), [true, false, true, false, false, false, false]);
  assert.deepEqual(strip.map((cell) => cell.isToday), [false, false, false, true, false, false, false]);
  assert.deepEqual(strip.map((cell) => cell.future), [false, false, false, false, true, true, true]);
  // On a Sunday the strip still starts on the Monday before.
  assert.equal(weekStrip(set(), today)[0].date, '2026-11-30');
});

test('a month grid is Monday first and counts only past and present active days', () => {
  const december = streakMonth(set('2026-12-01', '2026-12-06', '2026-12-20', '2026-11-30'), 2026, 11, today);
  assert.equal(december.leadingBlanks, 1); // 1 Dec 2026 is a Tuesday
  assert.equal(december.days.length, 31);
  assert.equal(december.activeCount, 2); // the 20th is in the future
  assert.equal(december.days[5].isToday, true);
  assert.equal(streakMonth(set(), 2026, 1, today).days.length, 28);
  assert.deepEqual(shiftMonth(2026, 0, -1), { year: 2025, month: 11 });
  assert.deepEqual(shiftMonth(2026, 11, 1), { year: 2027, month: 0 });
});

test('the longest run before today leaves today out', () => {
  assert.equal(longestStreakBefore(set('2026-12-04', '2026-12-05', '2026-12-06'), today), 2);
  assert.equal(longestStreakBefore(set('2026-11-01', '2026-11-02', '2026-11-03', '2026-12-06'), today), 3);
  assert.equal(longestStreakBefore(set('2026-12-06'), today), 0);
});

test('a milestone is celebrated once, on the day it is reached', () => {
  assert.equal(milestoneToCelebrate({ days: 7, includesToday: true }, today, null), 7);
  assert.equal(milestoneToCelebrate({ days: 7, includesToday: true }, today, milestoneKey(7, today)), null);
  assert.equal(milestoneToCelebrate({ days: 7, includesToday: false }, today, null), null);
  assert.equal(milestoneToCelebrate({ days: 8, includesToday: true }, today, null), null);
  assert.equal(milestoneToCelebrate({ days: 30, includesToday: true }, today, milestoneKey(7, today)), 30);
  assert.equal(milestoneKey(100, today), `100:${dayKey(today)}`);
  assert.deepEqual([nextMilestone(0), nextMilestone(7), nextMilestone(29), nextMilestone(100)], [7, 30, 30, null]);
});
