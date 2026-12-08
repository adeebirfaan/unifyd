import { expect, test } from '@playwright/test';
import { testClient } from './test-client';

const tag = `E2E Journal ${Date.now()} ${Math.random().toString(36).slice(2, 8)}`;
const OTHER_USER = '00000000-0000-4000-8000-00000000dead';

function entry(userId: string, fields: Record<string, unknown> = {}) {
  return {
    user_id: userId,
    entry_at: new Date('2026-12-08T09:00:00.000Z').toISOString(),
    title: `${tag} title`,
    body: `${tag} body`,
    category: 'personal',
    category_label: null,
    stickers: ['poof-happy', 'moon'],
    layout: null,
    ...fields,
  };
}

test('journal_entries: own entry CRUD, editable fields, RLS, and table checks', async () => {
  const { client, userId } = await testClient();
  let id = '';
  let inserted = false;
  const body = (suffix: string) => `${tag} ${suffix}`;
  try {
    const initialAt = new Date('2026-12-07T15:45:00.000Z').toISOString();
    const initialLayout = { v: 1, items: [{ id: 'text-1', kind: 'text', text: 'A saved page', x: 0.1, y: 0.06, scale: 1, rotation: 0 }] };
    const initial = entry(userId, { entry_at: initialAt, body: body('initial body'), layout: initialLayout });
    const created = await client.from('journal_entries').insert(initial).select('*').single();
    expect(created.error).toBeNull();
    id = created.data!.id;
    const { entry_at: expectedInitialAt, ...initialFields } = initial;
    expect(created.data).toMatchObject(initialFields);
    expect(Date.parse(created.data!.entry_at)).toBe(Date.parse(expectedInitialAt));
    inserted = true;

    const read = await client.from('journal_entries').select('*').eq('id', id).eq('user_id', userId).single();
    expect(read.error).toBeNull();
    expect(Object.keys(read.data!).sort()).toEqual(['body', 'category', 'category_label', 'created_at', 'entry_at', 'id', 'layout', 'stickers', 'title', 'updated_at', 'user_id']);
    expect(read.data).toMatchObject(initialFields);
    expect(read.data!.layout).toEqual(initialLayout);
    expect(Date.parse(read.data!.entry_at)).toBe(Date.parse(expectedInitialAt));
    expect(read.data!.created_at).toBeTruthy();
    expect(read.data!.updated_at).toBeTruthy();

    const nextAt = new Date('2026-12-06T11:20:00.000Z').toISOString();
    const changed = {
      entry_at: nextAt,
      title: `${tag} updated title`,
      body: body('updated body'),
      category: 'other',
      category_label: 'Journal topic',
      stickers: Array.from({ length: 12 }, (_, index) => 's'.repeat(index < 5 ? 33 : 32)),
      layout: { v: 1, items: [{ id: 'text-updated', kind: 'text', text: 'Updated page', x: 0.2, y: 0.2, scale: 1, rotation: 0 }] },
    };
    const update = await client.from('journal_entries').update(changed).eq('id', id).eq('user_id', userId).select('*').single();
    expect(update.error).toBeNull();
    const { entry_at: expectedUpdatedAt, ...changedFields } = changed;
    expect(update.data).toMatchObject({ id, user_id: userId, ...changedFields });
    expect(Date.parse(update.data!.entry_at)).toBe(Date.parse(expectedUpdatedAt));

    expect((await client.from('journal_entries').update({ user_id: OTHER_USER }).eq('id', id)).error).not.toBeNull();
    expect((await client.from('journal_entries').update({ created_at: '2020-01-01T00:00:00.000Z' }).eq('id', id)).error).not.toBeNull();
    expect((await client.from('journal_entries').insert(entry(OTHER_USER, { body: body('foreign user insert') }))).error).not.toBeNull();

    const badRows = [
      entry(userId, { body: '   ' }),
      entry(userId, { body: `${tag} ${'x'.repeat(5001 - tag.length - 1)}` }),
      entry(userId, { title: 'x'.repeat(81), body: body('title too long') }),
      entry(userId, { stickers: Array.from({ length: 13 }, (_, index) => `sticker-${index}`), body: body('thirteen stickers') }),
      entry(userId, { stickers: ['x'.repeat(401)], body: body('joined sticker length too long') }),
      entry(userId, { layout: 'not an object', body: body('layout not object') }),
      entry(userId, { layout: { v: 1, items: Array.from({ length: 19 }, (_, index) => ({ id: `item-${index}` })) }, body: body('nineteen layout items') }),
      entry(userId, { category: 'diary', body: body('invalid category') }),
      entry(userId, { category: 'personal', category_label: `${tag} label`, body: body('label on preset') }),
      entry(userId, { category: 'other', category_label: '  ', body: body('blank other label') }),
      entry(userId, { category: 'other', category_label: 'x'.repeat(31), body: body('long other label') }),
      entry(userId, { title: '  ', body: body('blank title') }),
    ];
    for (const bad of badRows) {
      expect((await client.from('journal_entries').insert(bad)).error, JSON.stringify({ title: bad.title, category: bad.category, category_label: bad.category_label, stickers: bad.stickers, bodyLength: String(bad.body).length })).not.toBeNull();
    }

    const removed = await client.from('journal_entries').delete().eq('id', id).eq('user_id', userId).select('id');
    expect(removed.error).toBeNull();
    expect(removed.data).toEqual([{ id }]);
    inserted = false;
    expect((await client.from('journal_entries').select('id').eq('id', id).eq('user_id', userId)).data).toEqual([]);
  } finally {
    // Also catches any invalid insert unexpectedly accepted by the live table.
    await client.from('journal_entries').delete().eq('user_id', userId).like('body', `${tag}%`);
    if (inserted) await client.from('journal_entries').delete().eq('id', id).eq('user_id', userId);
    await client.auth.signOut();
  }
});
