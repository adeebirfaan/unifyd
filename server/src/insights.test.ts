import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';

import { createApp } from './app.js';
import { buildInsightFacts, startOfLocalDay } from './insight-facts.js';
import type { FocusRow, InsightFacts, MoodRow, TaskRow } from './insight-facts.js';
import { groqMessages, groqPayload, validateSummary } from './insight-summary.js';

const KL = 'Asia/Kuala_Lumpur';
// 1 Nov 2026, 01:30 in Kuala Lumpur (still 31 Oct in UTC).
const now = new Date('2026-10-31T17:30:00Z');
const hoursFromNow = (hours: number) => new Date(now.getTime() + hours * 3_600_000).toISOString();

function facts(overrides: Partial<Parameters<typeof buildInsightFacts>[0]> = {}): InsightFacts {
  return buildInsightFacts({ expenses: [], monthlyBudget: null, tasks: [], moods: [], now, timeZone: KL, ...overrides });
}

test('local day boundaries follow the student time zone', () => {
  assert.equal(startOfLocalDay('2026-11-01', KL).toISOString(), '2026-10-31T16:00:00.000Z');
});

test('finance uses the local calendar month, integer cents, and budget balance', () => {
  const result = facts({
    monthlyBudget: '500.00',
    expenses: [
      { amount: '99.99', category: 'food', expense_date: '2026-10-31' }, // previous local month
      { amount: '12.10', category: 'food', expense_date: '2026-11-01' },
      { amount: '0.20', category: 'transport', expense_date: '2026-11-01' },
      { amount: 7.7, category: 'food', expense_date: '2026-11-30' },
    ],
  }).finance;
  assert.deepEqual(result, {
    monthStart: '2026-11-01', monthEnd: '2026-11-30', expenseCount: 3, spentCents: 2000,
    budgetCents: 50000, remainingCents: 48000, percentUsed: 4,
    topCategories: [{ category: 'food', percent: 99 }, { category: 'transport', percent: 1 }],
    // Monday 26 Oct to Sunday 1 Nov: the week crosses the month, so 31 Oct counts for the week but not the month.
    week: { start: '2026-10-26', end: '2026-11-01', spentCents: 11229, budgetCents: null, remainingCents: null, percentUsed: null },
  });
  assert.equal(facts({ monthlyBudget: 10, expenses: [{ amount: 15, category: 'other', expense_date: '2026-11-02' }] }).finance.remainingCents, -500);
});

test('the weekly budget is compared with this Monday-to-Sunday week only', () => {
  const week = facts({
    weeklyBudget: '100.00',
    expenses: [
      { amount: '25.50', category: 'food', expense_date: '2026-10-25' }, // Sunday of last week
      { amount: '30.00', category: 'food', expense_date: '2026-10-26' },
      { amount: '90.00', category: 'transport', expense_date: '2026-11-01' },
      { amount: '5.00', category: 'unknown', expense_date: '2026-10-27' }, // not a category, ignored like the month total
    ],
  }).finance.week;
  assert.deepEqual(week, { start: '2026-10-26', end: '2026-11-01', spentCents: 12000, budgetCents: 10000, remainingCents: -2000, percentUsed: 120 });
});

test('focus counts this week rounds by the local day they ended, in whole minutes', () => {
  const at = (date: string, time: string) => new Date(`${date}T${time}:00+08:00`).toISOString();
  const rounds: FocusRow[] = [
    { focus_seconds: 1500, status: 'completed', ended_at: at('2026-10-26', '00:10') },
    { focus_seconds: 659, status: 'partial', ended_at: at('2026-10-31', '23:50') },
    { focus_seconds: 1500, status: 'completed', ended_at: at('2026-10-25', '23:59') }, // last week
    { focus_seconds: 900, status: 'completed', ended_at: 'not a date' },
  ];
  assert.deepEqual(facts({ focusSessions: rounds }).focus, { weekStart: '2026-10-26', weekEnd: '2026-11-01', focusMinutes: 35, rounds: 2, completedRounds: 1 });
  assert.deepEqual(facts().focus, { weekStart: '2026-10-26', weekEnd: '2026-11-01', focusMinutes: 0, rounds: 0, completedRounds: 0 });
});

test('academic counts overdue, due-soon, recently completed, and the next deadline', () => {
  const tasks: TaskRow[] = [
    { title: 'Late lab', subject: 'BCS2233', deadline: hoursFromNow(-2), status: 'pending', completed_at: null },
    { title: 'Quiz', subject: 'BCN2113', deadline: hoursFromNow(5), status: 'ongoing', completed_at: null },
    { title: 'Report', subject: 'BCS2143', deadline: hoursFromNow(24 * 10), status: 'pending', completed_at: null },
    { title: 'Done', subject: 'X', deadline: hoursFromNow(-48), status: 'completed', completed_at: hoursFromNow(-24) },
    { title: 'Old', subject: 'X', deadline: hoursFromNow(-480), status: 'completed', completed_at: hoursFromNow(-24 * 9) },
  ];
  assert.deepEqual(facts({ tasks }).academic, {
    pending: 2, ongoing: 1, overdue: 1, dueSoon: 1, completedRecently: 1,
    nextDeadline: { title: 'Quiz', subject: 'BCN2113', deadline: hoursFromNow(5) },
  });
});

test('repeated low mood needs low check-ins on three different local days', () => {
  const at = (date: string, time = '10:00') => new Date(`${date}T${time}:00+08:00`).toISOString();
  const low = (date: string, time?: string): MoodRow => ({ mood_level: 2, stress_level: 4, recorded_at: at(date, time) });
  const sameDay = facts({ moods: [low('2026-10-30', '08:00'), low('2026-10-30', '12:00'), low('2026-10-30', '20:00')] }).wellness;
  assert.equal(sameDay.repeatedLowMood, false);
  assert.equal(sameDay.checkIns, 3);
  const threeDays = facts({ moods: [low('2026-10-26'), low('2026-10-29'), low('2026-11-01', '00:30')] }).wellness;
  assert.equal(threeDays.repeatedLowMood, true);
  // 25 Oct is outside the current seven local days (26 Oct to 1 Nov).
  assert.equal(facts({ moods: [low('2026-10-25'), low('2026-10-29'), low('2026-11-01', '00:30')] }).wellness.repeatedLowMood, false);
});

test('wellbeing comparison appears only with two check-ins in both windows', () => {
  const entry = (date: string, mood: number): MoodRow => ({ mood_level: mood, stress_level: 3, recorded_at: new Date(`${date}T09:00:00+08:00`).toISOString() });
  const one = facts({ moods: [entry('2026-10-20', 2), entry('2026-10-21', 2), entry('2026-10-30', 4)] }).wellness;
  assert.equal(one.moodVsPrevious, null);
  const both = facts({ moods: [entry('2026-10-20', 2), entry('2026-10-21', 2), entry('2026-10-30', 4), entry('2026-10-31', 5)] }).wellness;
  assert.deepEqual([both.averageMood, both.moodVsPrevious, both.stressVsPrevious], [4.5, 'higher', 'similar']);
});

const sampleFacts = facts({
  monthlyBudget: '500.00',
  expenses: [{ amount: '1234.50', category: 'food', expense_date: '2026-11-01' }],
  tasks: [{ title: 'Secret thesis title', subject: 'Private subject', deadline: hoursFromNow(5), status: 'pending', completed_at: null }],
  moods: [{ mood_level: 4, stress_level: 2, recorded_at: hoursFromNow(-1) }],
  weeklyBudget: '150.00',
  focusSessions: [{ focus_seconds: 3000, status: 'completed', ended_at: hoursFromNow(-3) }, { focus_seconds: 600, status: 'partial', ended_at: hoursFromNow(-2) }],
});
const payload = groqPayload(sampleFacts);

test('Groq payload contains aggregates only, never task text', () => {
  const text = JSON.stringify(groqMessages(payload, 'en'));
  assert.ok(!text.includes('Secret thesis title'));
  assert.ok(!text.includes('Private subject'));
  assert.equal(payload.finance.overBudgetBy, '734.50');
  assert.equal(payload.finance.remaining, null);
  assert.deepEqual(payload.finance.thisWeek, { period: 'this week, Monday to Sunday', spent: '1234.50', weeklyBudget: '150.00', remaining: null, overBudgetBy: '1084.50', percentOfBudgetUsed: 823 });
  assert.deepEqual(payload.focus, { period: 'this week, Monday to Sunday', focusMinutes: 60, focusRounds: 2, fullRoundsCompleted: 1 });
  assert.ok(!text.includes('ended_at') && !text.includes('2026-'), 'no dates or row fields reach Groq');
});

const good = {
  finance: 'You have spent RM 1,234.50 this month, which is RM 734.50 over your RM 500.00 budget.',
  academic: 'You have 1 pending task, with 1 due in the next 7 days.',
  focus: 'You focused for 60 minutes this week across 2 rounds, 1 of them a full round.',
  wellness: 'Your 1 check-in this week shows an average mood of 4 and stress of 2.',
};

test('a factual summary is accepted', () => {
  assert.deepEqual(validateSummary(JSON.stringify(good), payload), good);
});

test('a Malay request accepts Malay text and rejects an English reply', () => {
  const malay = {
    finance: 'Anda telah membelanjakan RM 1,234.50 bulan ini, melebihi bajet RM 500.00 sebanyak RM 734.50.',
    academic: 'Anda mempunyai 1 tugasan belum mula, dengan 1 tamat dalam 7 hari.',
    focus: 'Anda fokus selama 60 minit minggu ini dalam 2 pusingan.',
    wellness: 'Purata emosi anda ialah 4 dan tekanan 2 daripada 1 catatan.',
  };
  assert.deepEqual(validateSummary(JSON.stringify(malay), payload, 'ms'), malay);
  assert.equal(validateSummary(JSON.stringify(good), payload, 'ms'), null);
  assert.ok(groqMessages(payload, 'ms')[0]!.content.includes('Bahasa Melayu'));
});

test('invented numbers, unsafe language, and malformed shapes are rejected', () => {
  const reject = (change: Record<string, unknown>) => assert.equal(validateSummary(JSON.stringify({ ...good, ...change }), payload), null);
  reject({ finance: 'You have spent RM 1,300.00 this month.' });
  reject({ academic: 'You have 3 pending tasks.' });
  reject({ wellness: 'This may suggest depression.' });
  reject({ wellness: 'Your mood will likely improve next week.' });
  reject({ finance: 'Consider investing your savings.' });
  reject({ wellness: 'Anda mungkin mengalami kemurungan.' });
  reject({ academic: 'See https://example.com for help.' });
  reject({ extra: 'field' });
  reject({ focus: 'You focused for 90 minutes this week.' });
  const { focus: _focus, ...withoutFocus } = good;
  assert.equal(validateSummary(JSON.stringify(withoutFocus), payload), null);
  reject({ finance: 'x'.repeat(301) });
  reject({ finance: '' });
  assert.equal(validateSummary('not json', payload), null);
});

type Call = { messages: unknown };
function insightApp(options: { summarize?: ((messages: unknown) => Promise<string>) | null; loadFails?: boolean; rateLimit?: { max: number; windowMs: number } } = {}) {
  const calls: Call[] = [];
  const loads: { token: string; timeZone: string }[] = [];
  const app = createApp({
    verifyToken: async (token) => token === 'valid-test-token',
    detectText: async () => '',
    insights: {
      now: () => now,
      rateLimit: options.rateLimit,
      loadFacts: async (token, timeZone) => {
        loads.push({ token, timeZone });
        if (options.loadFails) throw new Error('database down');
        return { userId: 'user-1', facts: sampleFacts };
      },
      summarize: options.summarize === undefined
        ? async (messages) => { calls.push({ messages }); return JSON.stringify(good); }
        : options.summarize === null ? null : async (messages) => { calls.push({ messages }); return options.summarize!(messages); },
    },
  });
  return { app, calls, loads };
}

const post = (app: ReturnType<typeof createApp>, body: object = { language: 'en', timeZone: KL }, token = 'valid-test-token') =>
  request(app).post('/api/insights/generate').set('Authorization', `Bearer ${token}`).send(body);

test('insights require a verified sign-in before loading data', async () => {
  const { app, loads } = insightApp();
  await request(app).post('/api/insights/generate').send({}).expect(401);
  await post(app, {}, 'wrong').expect(401);
  assert.equal(loads.length, 0);
});

test('a valid AI summary is returned with verified facts and then reused', async () => {
  const { app, calls, loads } = insightApp();
  const first = await post(app).expect(200);
  assert.equal(first.body.source, 'ai');
  assert.deepEqual(first.body.summary, good);
  assert.equal(first.body.facts.finance.spentCents, 123450);
  assert.equal(first.body.fallbackReason, null);
  assert.deepEqual(loads[0], { token: 'valid-test-token', timeZone: KL });
  await post(app).expect(200);
  assert.equal(calls.length, 1, 'identical facts reuse the cached summary');
});

test('facts remain available when Groq is missing, failing, or unsafe', async () => {
  const cases = [
    { summarize: null, reason: 'not_configured' },
    { summarize: async () => { throw new Error('provider secret detail'); }, reason: 'unavailable' },
    { summarize: async () => JSON.stringify({ ...good, wellness: 'This is a diagnosis.' }), reason: 'invalid_response' },
  ] as const;
  for (const { summarize, reason } of cases) {
    const { app } = insightApp({ summarize });
    const response = await post(app).expect(200);
    assert.equal(response.body.source, 'fallback');
    assert.equal(response.body.summary, null);
    assert.equal(response.body.fallbackReason, reason);
    assert.equal(response.body.facts.academic.pending, 1);
    assert.ok(!JSON.stringify(response.body).includes('provider secret detail'));
  }
});

test('invalid time zones and unavailable data return safe errors', async () => {
  await post(insightApp().app, { timeZone: 'Mars/Base' }).expect(400);
  const failed = await post(insightApp({ loadFails: true }).app).expect(503);
  assert.equal(failed.body.error.code, 'FACTS_UNAVAILABLE');
  assert.ok(!JSON.stringify(failed.body).includes('database down'));
});

test('summary requests are rate limited per session before any data is loaded', async () => {
  const { app, loads } = insightApp({ rateLimit: { max: 2, windowMs: 60_000 } });
  await post(app).expect(200);
  await post(app).expect(200);
  const limited = await post(app).expect(429);
  assert.equal(limited.body.error.code, 'RATE_LIMITED');
  assert.equal(loads.length, 2);
});

test('Expo Web preflight is allowed for the insights endpoint', async () => {
  const response = await request(insightApp().app).options('/api/insights/generate').set('Origin', 'http://localhost:8081')
    .set('Access-Control-Request-Method', 'POST').expect(204);
  assert.equal(response.headers['access-control-allow-origin'], 'http://localhost:8081');
});

test('Groq requests retry one schema miss, never a rate limit, and use low reasoning', async () => {
  const { requestGroqSummary, GroqError } = await import('./insight-summary.js');
  const replies = (statuses: { status: number; code?: string }[]) => {
    const bodies: Record<string, unknown>[] = [];
    const fetchImpl = (async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      const next = statuses.shift()!;
      const body = next.status === 200 ? { choices: [{ message: { content: JSON.stringify(good) } }] } : { error: { code: next.code, failed_generation: 'private facts' } };
      return new Response(JSON.stringify(body), { status: next.status });
    }) as typeof fetch;
    return { fetchImpl, bodies };
  };
  const messages = groqMessages(payload, 'en');
  const retry = replies([{ status: 400, code: 'json_validate_failed' }, { status: 200 }]);
  assert.equal(await requestGroqSummary(messages, { apiKey: 'k', model: 'openai/gpt-oss-20b', fetchImpl: retry.fetchImpl }), JSON.stringify(good));
  assert.equal(retry.bodies.length, 2);
  assert.equal(retry.bodies[0]!.reasoning_effort, 'low');
  assert.equal(retry.bodies[0]!.include_reasoning, false);

  const limited = replies([{ status: 429, code: 'rate_limit_exceeded' }]);
  await assert.rejects(requestGroqSummary(messages, { apiKey: 'k', model: 'openai/gpt-oss-20b', fetchImpl: limited.fetchImpl }),
    (error: unknown) => error instanceof GroqError && error.status === 429 && !error.message.includes('private facts'));
  assert.equal(limited.bodies.length, 1);

  const other = replies([{ status: 200 }]);
  await requestGroqSummary(messages, { apiKey: 'k', model: 'llama-3.3-70b-versatile', fetchImpl: other.fetchImpl });
  assert.equal(other.bodies[0]!.reasoning_effort, undefined);
});
