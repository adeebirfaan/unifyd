import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { nudgeFor } from '../lib/wellbeingNudges.ts';

const facts = (overrides = {}) => ({
  finance: {
    monthStart: '2026-12-01', monthEnd: '2026-12-31', expenseCount: 0, spentCents: 0,
    budgetCents: 10000, remainingCents: 10000, percentUsed: 0, topCategories: [],
    week: { start: '2026-12-07', end: '2026-12-13', spentCents: 0, budgetCents: null, remainingCents: null, percentUsed: null },
  },
  academic: { pending: 0, ongoing: 0, overdue: 0, dueSoon: 0, completedRecently: 0, nextDeadline: null },
  wellness: { windowDays: 7, checkIns: 0, averageMood: null, averageStress: null, moodVsPrevious: null, stressVsPrevious: null, repeatedLowMood: false },
  focus: { weekStart: '2026-12-07', weekEnd: '2026-12-13', focusMinutes: 0, rounds: 0, completedRounds: 0 },
  ...overrides,
});

const due = (dueSoon, overdue = 0, wellness = {}) => facts({
  academic: { ...facts().academic, dueSoon, overdue },
  wellness: { ...facts().wellness, ...wellness },
});
const budget = (percentUsed, remainingCents = 100) => facts({
  finance: { ...facts().finance, budgetCents: 10000, remainingCents, percentUsed },
});

test('busy stress requires a busy week, two check-ins, and average stress of at least four', () => {
  assert.equal(nudgeFor(due(3, 0, { checkIns: 2, averageStress: 4 })).kind, 'busyStress');
  assert.equal(nudgeFor(due(3, 0, { checkIns: 2, averageStress: 3.9 })).kind, 'busyDue');
  assert.equal(nudgeFor(due(3, 0, { checkIns: 1, averageStress: 4 })).kind, 'busyDue');
  assert.equal(nudgeFor(due(2, 0, { checkIns: 2, averageStress: 4 })), null);
  assert.equal(nudgeFor(due(0, 1, { checkIns: 2, averageStress: 4 })).kind, 'busyStress');
});

test('busy due starts at three and returns the due-soon count', () => {
  assert.equal(nudgeFor(due(2)), null);
  assert.deepEqual(nudgeFor(due(3)), {
    kind: 'busyDue', title: 'nudge.busyDue.title', body: 'nudge.busyDue.body', params: { count: 3 },
    action: 'planner', actionLabel: 'nudge.openStudies',
  });
  assert.equal(nudgeFor(due(5)).params.count, 5);
});

test('overdue nudges distinguish one and many and precede budget nudges', () => {
  assert.deepEqual(nudgeFor(due(0, 1)), {
    kind: 'overdueOne', title: 'nudge.overdue.title', body: 'nudge.overdueOne.body', params: {},
    action: 'planner', actionLabel: 'nudge.openStudies',
  });
  assert.deepEqual(nudgeFor(due(0, 4)), {
    kind: 'overdueMany', title: 'nudge.overdue.title', body: 'nudge.overdueMany.body', params: { count: 4 },
    action: 'planner', actionLabel: 'nudge.openStudies',
  });
  assert.equal(nudgeFor({ ...budget(100), academic: { ...facts().academic, overdue: 1 } }).kind, 'overdueOne');
});

test('budget near starts at 80 percent and floors the displayed percent', () => {
  assert.equal(nudgeFor(budget(79)), null);
  assert.deepEqual(nudgeFor(budget(80.9)), {
    kind: 'budgetNear', title: 'nudge.budget.title', body: 'nudge.budgetNear.body', params: { percent: 80 },
    action: 'wallet', actionLabel: 'nudge.openFinance',
  });
  assert.equal(nudgeFor(budget(99)).kind, 'budgetNear');
  assert.deepEqual(nudgeFor(budget(100, 4)), {
    kind: 'budgetNear', title: 'nudge.budget.title', body: 'nudge.budgetNear.body', params: { percent: 99 },
    action: 'wallet', actionLabel: 'nudge.openFinance',
  });
});

test('budget over is determined by a non-positive remaining balance', () => {
  assert.equal(nudgeFor(budget(99, 1)).kind, 'budgetNear');
  assert.equal(nudgeFor(budget(100, 4)).kind, 'budgetNear');
  assert.deepEqual(nudgeFor(budget(100, 0)), {
    kind: 'budgetOver', title: 'nudge.budget.title', body: 'nudge.budgetOver.body', params: {},
    action: 'wallet', actionLabel: 'nudge.openFinance',
  });
  assert.equal(nudgeFor(budget(99, -1)).kind, 'budgetOver');
});

test('weekly budget nudges apply when no monthly budget is set', () => {
  const weekly = (percentUsed, remainingCents = 100) => facts({
    finance: { ...facts().finance, budgetCents: null, remainingCents: null, percentUsed: null,
      week: { ...facts().finance.week, budgetCents: 10000, remainingCents, percentUsed } },
  });

  assert.deepEqual(nudgeFor(weekly(85)), {
    kind: 'budgetNearWeek', title: 'nudge.budget.title', body: 'nudge.budgetNearWeek.body', params: { percent: 85 },
    action: 'wallet', actionLabel: 'nudge.openFinance',
  });
  assert.deepEqual(nudgeFor(weekly(100, 4)), {
    kind: 'budgetNearWeek', title: 'nudge.budget.title', body: 'nudge.budgetNearWeek.body', params: { percent: 99 },
    action: 'wallet', actionLabel: 'nudge.openFinance',
  });
  assert.equal(nudgeFor(weekly(100, 0)).kind, 'budgetOverWeek');
  assert.equal(nudgeFor(weekly(99, -1)).kind, 'budgetOverWeek');
});

test('monthly budget nudges take priority over weekly nudges, after study rules', () => {
  const withWeek = (monthPercent, monthRemaining, weekPercent, weekRemaining = 100) => facts({
    finance: { ...facts().finance, budgetCents: 10000, remainingCents: monthRemaining, percentUsed: monthPercent,
      week: { ...facts().finance.week, budgetCents: 10000, remainingCents: weekRemaining, percentUsed: weekPercent } },
  });

  assert.equal(nudgeFor(withWeek(100, 0, 85)).kind, 'budgetOver');
  assert.equal(nudgeFor(withWeek(85, 1500, 90)).kind, 'budgetNear');
  assert.equal(nudgeFor({ ...withWeek(85, 1500, 90), academic: { ...facts().academic, dueSoon: 3 } }).kind, 'busyDue');
});

test('missing budget yields no budget nudge and a quiet week yields null', () => {
  assert.equal(nudgeFor(budget(null, -100)), null);
  assert.equal(nudgeFor(facts()), null);
});

test('priority is busy stress, busy due, overdue, then budget', () => {
  assert.equal(nudgeFor({ ...budget(120, -20), academic: { ...facts().academic, dueSoon: 3, overdue: 2 }, wellness: { ...facts().wellness, checkIns: 2, averageStress: 4 } }).kind, 'busyStress');
  assert.equal(nudgeFor({ ...budget(120, -20), academic: { ...facts().academic, dueSoon: 3, overdue: 1 } }).kind, 'busyDue');
  assert.equal(nudgeFor({ ...budget(120, -20), academic: { ...facts().academic, overdue: 2 } }).kind, 'overdueMany');
});

test('all nudge title, body, and action-label keys exist in English and Malay tables', () => {
  const source = readFileSync(new URL('../constants/i18n.ts', import.meta.url), 'utf8');
  const english = source.slice(source.indexOf('const en = {'), source.indexOf('\n} as const;'));
  const malay = source.slice(source.indexOf('const ms: Record<TranslationKey, string> = {'), source.indexOf('\n};', source.indexOf('const ms: Record<TranslationKey, string> = {')));
  const returned = [
    nudgeFor(due(3, 0, { checkIns: 2, averageStress: 4 })), nudgeFor(due(3)), nudgeFor(due(0, 1)), nudgeFor(due(0, 2)),
    nudgeFor(budget(100, 0)), nudgeFor(budget(80)),
  ];
  const keys = new Set(returned.flatMap((nudge) => nudge ? [nudge.title, nudge.body, nudge.actionLabel] : []));
  assert.ok(keys.size > 0);
  for (const key of keys) {
    const quoted = `'${key}':`;
    assert.ok(english.includes(quoted), `English translation missing ${key}`);
    assert.ok(malay.includes(quoted), `Malay translation missing ${key}`);
  }
});
