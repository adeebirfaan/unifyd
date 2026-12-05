import assert from 'node:assert/strict';
import test from 'node:test';

import { translate } from '../constants/i18n.ts';
import { buildDashboardFacts } from '../lib/dashboardFacts.ts';
import { quickWeekSummary } from '../lib/weekSummary.ts';

const now = new Date(2026, 10, 5, 12); // Thursday 5 Nov 2026, local
const en = (key, values) => translate('en', key, values);
const ms = (key, values) => translate('ms', key, values);
const at = (day, hour = 10) => new Date(2026, 10, day, hour).toISOString();

function facts(overrides = {}) {
  return buildDashboardFacts({ expenses: [], monthlyBudget: null, tasks: [], moods: [], now, ...overrides });
}

test('empty records give a gentle "nothing yet" line in every section', () => {
  assert.deepEqual(quickWeekSummary(facts(), en, 'en'), {
    finance: 'No expenses recorded this month yet.',
    academic: 'No open tasks right now.',
    focus: 'No Focus rounds yet this week.',
    wellness: 'No check-ins in the last 7 days.',
  });
});

test('money uses the weekly budget first, then the monthly one, with exact ringgit', () => {
  const expenses = [
    { amount: '1200.00', category: 'food', expense_date: '2026-11-02' },
    { amount: '34.50', category: 'transport', expense_date: '2026-11-04' },
  ];
  assert.equal(quickWeekSummary(facts({ expenses, monthlyBudget: '2000', weeklyBudget: '1000' }), en, 'en').finance,
    'You’ve spent RM 1,234.50 this month across 2 expenses. This week you’re RM 234.50 over your RM 1,000.00 weekly budget.');
  assert.equal(quickWeekSummary(facts({ expenses: expenses.slice(1), monthlyBudget: '100' }), en, 'en').finance,
    'You’ve spent RM 34.50 this month across 1 expense. You’ve used 34.5% of your RM 100.00 monthly budget, with RM 65.50 left.');
});

test('studies, focus, and mood describe counts and averages only', () => {
  const tasks = [
    { title: 'Lab', subject: 'A', deadline: new Date(2026, 10, 4).toISOString(), status: 'pending', completed_at: null },
    { title: 'Quiz', subject: 'B', deadline: new Date(2026, 10, 7).toISOString(), status: 'ongoing', completed_at: null },
    { title: 'Done', subject: 'C', deadline: new Date(2026, 10, 3).toISOString(), status: 'completed', completed_at: at(3) },
  ];
  const focusSessions = [
    { focus_seconds: 3000, status: 'completed', ended_at: at(2) },
    { focus_seconds: 1500, status: 'completed', ended_at: at(4) },
  ];
  const moods = [1, 2, 3].map((day) => ({ mood_level: 2, stress_level: 4, recorded_at: at(day) }));
  const summary = quickWeekSummary(facts({ tasks, focusSessions, moods }), en, 'en');
  assert.equal(summary.academic, '2 open tasks: 1 overdue, 1 due in the next 7 days. You finished 1 task in the last 7 days.');
  assert.equal(summary.focus, 'You focused for 1 h 15 min this week across 2 rounds.');
  assert.equal(summary.wellness, 'From 3 check-ins in the last 7 days, your average mood was 2 of 5 and stress 4 of 5. Some days felt low. Get help is always in Wellbeing.');
  assert.ok(!JSON.stringify(summary).includes('Lab') && !JSON.stringify(summary).includes('Quiz'), 'task titles never appear');
});

test('the Malay summary uses Malay strings throughout', () => {
  const summary = quickWeekSummary(facts({ focusSessions: [{ focus_seconds: 900, status: 'partial', ended_at: at(4) }] }), ms, 'ms');
  assert.equal(summary.focus, 'Anda fokus selama 15 min minggu ini dalam 1 pusingan.');
  assert.equal(summary.finance, 'Belum ada perbelanjaan direkodkan bulan ini.');
});
