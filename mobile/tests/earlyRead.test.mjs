import assert from 'node:assert/strict';
import { test } from 'node:test';
import { earlyRead } from '../lib/earlyRead.ts';

test('an early read is used once, only for its own student and only while fresh', async (t) => {
  t.mock.timers.enable({ apis: ['Date'] });
  let reads = 0;
  const read = earlyRead(async (userId) => `${userId}-${++reads}`);
  read.start('a');
  assert.equal(await read.open('a'), 'a-1');
  assert.equal(await read.open('a'), 'a-2');
  read.start('a');
  assert.equal(await read.open('b'), 'b-4');
  read.start('a');
  t.mock.timers.tick(16_000);
  assert.equal(await read.open('a'), 'a-6');
});

test('an early read that fails reports to the screen that opens it', async () => {
  const read = earlyRead(async () => { throw new Error('offline'); });
  read.start('a');
  await assert.rejects(read.open('a'), /offline/);
});
