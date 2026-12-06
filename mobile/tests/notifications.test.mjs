import assert from 'node:assert/strict';
import test from 'node:test';

import { buildNotifications, parseSeen, percentUsed, seenAfterOpening, unseenNotifications } from '../lib/notifications.ts';

// Tests run with TZ=Asia/Kuala_Lumpur; "now" is Sun 6 Dec 2026, 10:00 local.
const now = new Date(2026, 11, 6, 10, 0);
const at = (day, hour = 9) => new Date(2026, 11, day, hour, 0).toISOString();
const base = { now, tasks: [], subscriptions: [], budgets: [], checkedInToday: true, today: '2026-12-06' };
const build = (fields) => buildNotifications({ ...base, ...fields });
const kinds = (items) => items.map((item) => item.kind);

test('active tasks: past deadlines are overdue, the next 48 hours are due soon, later and finished tasks are left out', () => {
  const items = build({ tasks: [
    { id: 'late', title: 'Late essay', deadline: at(5), status: 'pending' },
    { id: 'soon', title: 'Quiz', deadline: at(7, 9), status: 'ongoing' },
    { id: 'edge', title: 'Edge', deadline: at(8, 10), status: 'pending' },
    { id: 'later', title: 'Later', deadline: at(8, 11), status: 'pending' },
    { id: 'done', title: 'Done', deadline: at(5), status: 'completed' },
    { id: 'none', title: 'No date', deadline: null, status: 'pending' },
  ] });
  assert.deepEqual(items.map((item) => [item.kind, item.taskId]), [['taskOverdue', 'late'], ['taskDue', 'soon'], ['taskDue', 'edge']]);
  assert.equal(items[0].name, 'Late essay');
});

test('budgets: 80% or more is near, spending past the budget is over, exactly 100% is still near, no budget is skipped', () => {
  const items = build({ budgets: [
    { period: 'monthly', start: '2026-12-01', budgetCents: 50000, spentCents: 39990 },
    { period: 'weekly', start: '2026-11-30', budgetCents: 10000, spentCents: 10000 },
  ] });
  assert.deepEqual(items.map((item) => [item.kind, item.budget]), [['budgetNear', { period: 'weekly', percent: 100 }]]);
  const over = build({ budgets: [{ period: 'monthly', start: '2026-12-01', budgetCents: 50000, spentCents: 50001 }, { period: 'weekly', start: '2026-11-30', budgetCents: null, spentCents: 900 }] });
  assert.deepEqual(kinds(over), ['budgetOver']);
  assert.equal(over[0].id, 'budget-over:monthly:2026-12-01');
  assert.equal(percentUsed(39990, 50000), 79);
});

test('subscriptions keep their attention status, and the inbox orders problems first, then due items, then the quiet invite', () => {
  const items = build({
    checkedInToday: false,
    tasks: [{ id: 't1', title: 'Quiz', deadline: at(7), status: 'pending' }, { id: 't0', title: 'Late', deadline: at(4), status: 'pending' }],
    subscriptions: [{ id: 's2', name: 'Gym', date: '2026-12-09', status: 'soon' }, { id: 's1', name: 'Spotify', date: '2026-12-06', status: 'today' }, { id: 's0', name: 'Cloud', date: '2026-12-01', status: 'overdue' }],
    budgets: [{ period: 'monthly', start: '2026-12-01', budgetCents: 100, spentCents: 200 }, { period: 'weekly', start: '2026-11-30', budgetCents: 100, spentCents: 85 }],
  });
  assert.deepEqual(kinds(items), ['taskOverdue', 'budgetOver', 'subscriptionOverdue', 'subscriptionToday', 'taskDue', 'budgetNear', 'subscriptionSoon', 'checkIn']);
  assert.equal(items.at(-1).id, 'checkin:2026-12-06');
  assert.equal(items.at(-1).quiet, true);
});

test('the check-in invite appears only when today has no check-in, and not when that could not be read', () => {
  assert.deepEqual(kinds(build({ checkedInToday: false })), ['checkIn']);
  assert.deepEqual(build({ checkedInToday: true }), []);
  assert.deepEqual(build({ checkedInToday: null }), []);
});

test('unseen items exclude quiet ones; opening remembers exactly what is shown; a moved deadline is a new item', () => {
  const first = build({ checkedInToday: false, tasks: [{ id: 't', title: 'Quiz', deadline: at(7), status: 'pending' }] });
  assert.deepEqual(kinds(unseenNotifications(first, new Set())), ['taskDue']);
  const seen = new Set(seenAfterOpening(first));
  assert.equal(seen.size, 2);
  assert.deepEqual(unseenNotifications(first, seen), []);
  const moved = build({ tasks: [{ id: 't', title: 'Quiz', deadline: at(7, 15), status: 'pending' }] });
  assert.equal(unseenNotifications(moved, seen).length, 1);
});

test('the stored seen list is read defensively', () => {
  assert.deepEqual([...parseSeen('["a","b",3]')], ['a', 'b']);
  assert.equal(parseSeen('{"a":1}').size, 0);
  assert.equal(parseSeen('not json').size, 0);
  assert.equal(parseSeen(null).size, 0);
});

test('the inbox groups items by module (Studies, Finance, Wellbeing), keeps urgency order inside, and leaves out empty groups', async () => {
  const { groupNotifications } = await import('../lib/notifications.ts');
  const items = build({
    tasks: [{ id: 'late', title: 'Late', deadline: at(5), status: 'pending' }, { id: 'soon', title: 'Soon', deadline: at(7), status: 'pending' }],
    budgets: [{ period: 'monthly', start: '2026-12-01', budgetCents: 10000, spentCents: 9000 }],
    checkedInToday: false,
  });
  const groups = groupNotifications(items);
  assert.deepEqual(groups.map((group) => [group.module, kinds(group.items)]), [
    ['studies', ['taskOverdue', 'taskDue']], ['finance', ['budgetNear']], ['wellbeing', ['checkIn']],
  ]);
  assert.deepEqual(groupNotifications(build({ checkedInToday: false })).map((group) => group.module), ['wellbeing']);
  assert.deepEqual(groupNotifications([]), []);
});
