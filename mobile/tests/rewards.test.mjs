import assert from 'node:assert/strict';
import test from 'node:test';

import { REWARD_GOALS, goalReachedToday, nextGoal, parseVouchers, setVoucherUsed, unlockVouchers, voucherCode } from '../lib/rewards.ts';

test('codes carry their goal and avoid letters that look alike', () => {
  assert.equal(voucherCode(7, () => 0), 'POOF7-AAAA');
  for (let index = 0; index < 200; index++) assert.match(voucherCode(100), /^POOF100-[A-HJKMNP-Z2-9]{4}$/);
});

test('each goal the longest streak reached unlocks once; nothing new returns the same list', () => {
  assert.deepEqual(unlockVouchers([], 2), []);
  const week = unlockVouchers([], 7, () => 0);
  assert.deepEqual(week.map((voucher) => voucher.goal), [3, 7]);
  assert.equal(unlockVouchers(week, 7), week);
  // A shorter streak later never takes a voucher away.
  assert.equal(unlockVouchers(week, 0), week);
  const used = setVoucherUsed(week, 3, true);
  const later = unlockVouchers(used, 14, () => 0.5);
  assert.deepEqual(later.map((voucher) => [voucher.goal, voucher.used]), [[3, true], [7, false], [14, false]]);
  assert.equal(later[0].code, week[0].code);
  assert.equal(setVoucherUsed(used, 3, false)[0].used, false);
});

test('the next goal is the first still locked, and none after the last', () => {
  assert.equal(nextGoal([]), 3);
  assert.equal(nextGoal(unlockVouchers([], 30)), 100);
  assert.equal(nextGoal(unlockVouchers([], 100)), null);
  assert.equal(REWARD_GOALS.length, 5);
});

test('a goal is announced only on the day it is first reached', () => {
  const streak = (days, includesToday = true) => ({ days, includesToday });
  assert.deepEqual(REWARD_GOALS.map((goal) => goalReachedToday(streak(goal), goal - 1)), [...REWARD_GOALS]);
  assert.equal(goalReachedToday(streak(4), 3), null);
  assert.equal(goalReachedToday(streak(3, false), 3), null);
  // An earlier run of the same length or longer already unlocked that voucher.
  assert.equal(goalReachedToday(streak(3), 3), null);
  assert.equal(goalReachedToday(streak(7), 12), null);
});

test('saved vouchers: a round trip keeps them; broken, unknown and repeated entries are dropped', () => {
  const list = setVoucherUsed(unlockVouchers([], 14), 7, true);
  assert.deepEqual(parseVouchers(JSON.stringify(list)), list);
  for (const raw of [null, '', '{', '{}', 'null']) assert.deepEqual(parseVouchers(raw), []);
  assert.deepEqual(parseVouchers(JSON.stringify([null, { goal: 5, code: 'POOF5-AAAA' }, { goal: 7, code: 'x' }, { goal: 3, code: 'POOF3-AAAA', used: 'yes' }, { goal: 3, code: 'POOF3-BBBB' }])),
    [{ goal: 3, code: 'POOF3-AAAA', used: false }]);
});
