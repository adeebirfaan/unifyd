import assert from 'node:assert/strict';
import test from 'node:test';

import { budgetPeriodAt, clampPeriodOffset, comparisonWindow, filterExpenses, periodLabel } from '../lib/financePeriods.ts';

const today = new Date(2026, 11, 6, 15); // Sunday 6 December 2026, local time

test('offset 0 is the current week (Monday start) and month', () => {
  assert.deepEqual(budgetPeriodAt('weekly', 0, today), { start: '2026-11-30', end: '2026-12-06' });
  assert.deepEqual(budgetPeriodAt('monthly', 0, today), { start: '2026-12-01', end: '2026-12-31' });
});

test('earlier periods step back whole weeks and calendar months, across a year and February', () => {
  assert.deepEqual(budgetPeriodAt('weekly', -1, today), { start: '2026-11-23', end: '2026-11-29' });
  assert.deepEqual(budgetPeriodAt('monthly', -1, today), { start: '2026-11-01', end: '2026-11-30' });
  assert.deepEqual(budgetPeriodAt('monthly', -12, today), { start: '2025-12-01', end: '2025-12-31' });
  assert.deepEqual(budgetPeriodAt('monthly', -10, today), { start: '2026-02-01', end: '2026-02-28' });
  assert.deepEqual(budgetPeriodAt('monthly', 0, new Date(2026, 0, 31, 12)), { start: '2026-01-01', end: '2026-01-31' });
  assert.deepEqual(budgetPeriodAt('weekly', 0, new Date(2027, 0, 2, 12)), { start: '2026-12-28', end: '2027-01-03' });
});

test('offsets never go into the future or past the limit', () => {
  assert.equal(clampPeriodOffset('monthly', 1), 0);
  assert.equal(clampPeriodOffset('monthly', -30), -24);
  assert.equal(clampPeriodOffset('weekly', -60), -52);
  assert.equal(clampPeriodOffset('weekly', -3), -3);
});

test('period labels are short: a month name, or a week range that adds months and years only when they differ', () => {
  assert.equal(periodLabel('monthly', '2026-12-01', '2026-12-31', 'en'), 'December 2026');
  assert.equal(periodLabel('monthly', '2026-12-01', '2026-12-31', 'ms'), 'Disember 2026');
  assert.equal(periodLabel('weekly', '2026-12-07', '2026-12-13', 'en'), '7 – 13 Dec 2026');
  assert.equal(periodLabel('weekly', '2026-11-30', '2026-12-06', 'en'), '30 Nov – 6 Dec 2026');
  assert.equal(periodLabel('weekly', '2026-12-28', '2027-01-03', 'en'), '28 Dec 2026 – 3 Jan 2027');
});

test('search matches every word in the title or notes, ignoring case and accents, together with the category', () => {
  const rows = [
    { id: 'a', title: 'Grab to campus', notes: null, category: 'transport' },
    { id: 'b', title: 'Tealive', notes: 'with Aina', category: 'food' },
    { id: 'c', title: 'Café latte', notes: '', category: 'food' },
    { id: 'd', title: 'Grab food', notes: 'nasi lemak', category: 'food' },
  ];
  const ids = (list) => list.map((row) => row.id);
  assert.deepEqual(ids(filterExpenses(rows, null, '')), ['a', 'b', 'c', 'd']);
  assert.deepEqual(ids(filterExpenses(rows, null, '  grab ')), ['a', 'd']);
  assert.deepEqual(ids(filterExpenses(rows, 'food', 'grab')), ['d']);
  assert.deepEqual(ids(filterExpenses(rows, null, 'aina')), ['b']);
  assert.deepEqual(ids(filterExpenses(rows, null, 'cafe')), ['c']);
  assert.deepEqual(ids(filterExpenses(rows, null, 'grab lemak')), ['d']);
  assert.deepEqual(ids(filterExpenses(rows, 'transport', 'tealive')), []);
});

test('comparison window: the same days of the period before now, the whole period before in the past', () => {
  const today = new Date(2026, 11, 12, 15);
  assert.deepEqual(comparisonWindow('monthly', 0, 12, today), { start: '2026-11-01', end: '2026-11-12' });
  // 31 days of December against a 30-day November stops at November's end.
  assert.deepEqual(comparisonWindow('monthly', 0, 31, new Date(2026, 11, 31, 9)), { start: '2026-11-01', end: '2026-11-30' });
  assert.deepEqual(comparisonWindow('monthly', -1, 30, today), { start: '2026-10-01', end: '2026-10-31' });
  // Saturday 12 December 2026 is day 6 of the week starting Monday 7 December.
  assert.deepEqual(comparisonWindow('weekly', 0, 6, today), { start: '2026-11-30', end: '2026-12-05' });
  assert.deepEqual(comparisonWindow('weekly', -2, 7, today), { start: '2026-11-16', end: '2026-11-22' });
});
