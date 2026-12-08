import assert from 'node:assert/strict';
import test from 'node:test';

import { buildHomeCards } from '../lib/homeCards.ts';

// Run with TZ=Asia/Kuala_Lumpur. Wednesday 18 Nov 2026, 10:00 local (week Mon 16 – Sun 22, 30-day month).
const now = new Date(2026, 10, 18, 10, 0);
const at = (day, hour = 12) => new Date(2026, 10, day, hour).toISOString();
const empty = { expenses: [], monthlyBudget: null, tasks: [], moods: [], now };

test('finance: every category with spending, largest first, today, and what is left per day', () => {
  const cards = buildHomeCards({
    ...empty,
    monthlyBudget: '300.00',
    expenses: [
      { amount: '10.50', category: 'food', expense_date: '2026-11-18' },
      { amount: '40.00', category: 'transport', expense_date: '2026-11-02' },
      { amount: '29.50', category: 'food', expense_date: '2026-11-17' },
      { amount: '5.00', category: 'personal', expense_date: '2026-10-31' }, // last month
      { amount: '9.99', category: 'unknown', expense_date: '2026-11-18' }, // not a category
    ],
  }).finance;
  assert.deepEqual(cards.categories, [{ category: 'food', cents: 4000 }, { category: 'transport', cents: 4000 }]);
  assert.equal(cards.todayCents, 1050);
  assert.equal(cards.daysLeft, 13); // 18–30 November, today included
  assert.equal(cards.perDayLeftCents, Math.floor(22000 / 13));
});

test('finance: no per-day figure without a budget or when over it', () => {
  assert.equal(buildHomeCards(empty).finance.perDayLeftCents, null);
  const over = buildHomeCards({ ...empty, monthlyBudget: '10.00', expenses: [{ amount: '12.00', category: 'food', expense_date: '2026-11-18' }] });
  assert.equal(over.finance.perDayLeftCents, null);
  assert.deepEqual(buildHomeCards(empty).finance.categories, []);
});

test('studies: this week\'s tasks done, due later today, and the next two open tasks', () => {
  const task = (title, deadline, status = 'pending') => ({ title, subject: 'S', deadline, status, completed_at: status === 'completed' ? deadline : null });
  const cards = buildHomeCards({
    ...empty,
    tasks: [
      task('Mon quiz', at(16), 'completed'),
      task('Late lab', at(18, 8)), // earlier today: overdue, not "due today"
      task('Tonight', at(18, 21)),
      task('Friday', at(20), 'ongoing'),
      task('Next week', at(24)),
      task('Bad date', 'not a date'),
    ],
  }).studies;
  assert.equal(cards.weekDue, 4);
  assert.equal(cards.weekDone, 1);
  assert.equal(cards.dueToday, 1);
  assert.deepEqual(cards.upNext.map((entry) => entry.title), ['Tonight', 'Friday']);
});

test('wellbeing: seven local days ending today, one average per day', () => {
  const mood = (level, day, hour) => ({ mood_level: level, stress_level: 3, recorded_at: at(day, hour) });
  const cards = buildHomeCards({ ...empty, moods: [mood(2, 18, 9), mood(4, 18, 20), mood(5, 12), mood(1, 11)] }).wellbeing;
  assert.deepEqual(cards.days.map((day) => day.date), ['2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15', '2026-11-16', '2026-11-17', '2026-11-18']);
  assert.equal(cards.days[0].mood, 5);
  assert.equal(cards.days[6].mood, 3);
  assert.equal(cards.daysCheckedIn, 2); // the 11th is outside the seven days
  assert.equal(cards.checkedInToday, true);
  assert.equal(buildHomeCards(empty).wellbeing.checkedInToday, false);
});
