import { expect, test } from '@playwright/test';
import { testClient } from './test-client';

const email = process.env.E2E_TEST_EMAIL!;
const password = process.env.E2E_TEST_PASSWORD!;
const prefix = `E2E Journal ${Date.now()} ${Math.random().toString(36).slice(2, 8)}`;

test('Journal scrapbook validates, creates, edits, filters, reopens, deletes, and links from Reflect', async ({ page }) => {
  let entryId = '';
  page.on('response', async (response) => {
    if (!response.url().includes('/rest/v1/journal_entries') || response.request().method() !== 'POST' || !response.ok()) return;
    const payload = await response.json().catch(() => null);
    const row = Array.isArray(payload) ? payload[0] : payload;
    if (typeof row?.id === 'string') entryId = row.id;
  });
  const visibleText = (text: string) => page.getByText(text, { exact: true }).locator('visible=true').first();
  const addTextBox = async (text: string) => {
    await page.getByTestId('page-add-text').click();
    await page.getByTestId('page-text-input').fill(text);
    await page.getByTestId('page-text-done').getByRole('button').click();
  };
  const addSticker = async (id: string) => {
    await page.getByTestId('page-add-sticker').click();
    await page.getByTestId(`page-sticker-${id}`).click();
  };
  const finishToolbar = () => page.getByTestId('page-tool-done').click();

  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByRole('textbox', { name: 'Email' }).fill(email);
    await page.getByRole('textbox', { name: 'Password' }).fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.getByRole('tab', { name: 'Wellbeing' }).click();

    await page.getByTestId('mind-journal').click();
    await expect(page.getByRole('heading', { name: 'Journal', exact: true }).locator('visible=true').first()).toBeVisible();
    await page.getByTestId('journal-new').click();
    await expect(page.getByTestId('journal-form')).toBeVisible();

    await page.getByTestId('journal-save').getByRole('button').click();
    await expect(visibleText('Add some writing to the page first.')).toBeVisible();
    await page.getByTestId('journal-category-other').click();
    await page.getByTestId('journal-save').getByRole('button').click();
    await expect(visibleText('Name the category.')).toBeVisible();

    await page.getByTestId('journal-category-study').click();
    const title = `${prefix} title`;
    const firstText = `${prefix} scrapbook line one\nline two`;
    const editedText = `${prefix} edited scrapbook text`;
    await page.getByTestId('journal-title').fill(title);
    await addTextBox(firstText);
    await finishToolbar();
    await addSticker('poof-happy');
    await finishToolbar();
    await addSticker('moon');
    await finishToolbar();
    await expect(page.getByTestId('page-add-sticker')).toContainText('Sticker 2/12');

    const textItem = page.locator('[data-testid^="page-item-"]').filter({ hasText: firstText.split('\n')[0] }).first();
    await textItem.click();
    await page.getByTestId('page-tool-edit').click();
    await page.getByTestId('page-text-input').fill(editedText);
    await page.getByTestId('page-text-done').getByRole('button').click();
    await finishToolbar();

    const stickerItems = page.locator('[data-testid^="page-item-"]').filter({ has: page.locator('img') });
    await expect(stickerItems).toHaveCount(2);
    await stickerItems.nth(0).click();
    await page.getByTestId('page-tool-remove').click();
    await expect(page.locator('[data-testid^="page-item-"]')).toHaveCount(2);

    await page.getByTestId('journal-save').getByRole('button').click();
    await expect(visibleText('Entry saved.')).toBeVisible();
    await expect.poll(() => entryId).not.toBe('');
    let row = page.getByTestId(`journal-entry-${entryId}`);
    await expect(row).toBeVisible();
    await expect(row).toContainText(title);
    await expect(visibleText('Today')).toBeVisible();

    // The filter button (2026-12-23): a choice applies only with "Show entries", and shows as a removable tag.
    const choose = async (id: string) => {
      await page.getByTestId('journal-filter').click();
      await page.getByTestId(`journal-filter-${id}`).click();
      await page.getByRole('button', { name: 'Show entries' }).click();
      await expect(page.getByTestId('journal-filter-panel')).toHaveCount(0);
    };
    await choose('study');
    await expect(page.getByTestId('journal-tag')).toContainText('Study');
    await expect(row).toBeVisible();
    // An empty Health list whatever the account holds (the sample data has Health entries of its own).
    const healthOnly = (url: URL) => url.pathname.endsWith('/rest/v1/journal_entries') && url.searchParams.get('category') === 'eq.health';
    await page.route(healthOnly, (route) => route.request().method() === 'GET'
      ? route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '[]' }) : route.continue());
    await choose('health');
    await expect(page.getByTestId('journal-tag')).toContainText('Health');
    await expect(page.getByTestId('journal-empty')).toBeVisible();
    await expect(row).toHaveCount(0);
    await page.getByRole('button', { name: 'Remove filter: Health' }).click();
    await expect(page.getByTestId('journal-tag')).toHaveCount(0);
    await expect(row).toBeVisible();

    await row.click();
    await expect(page.getByTestId('journal-view')).toBeVisible();
    await expect(page.getByTestId('journal-view-page')).toBeVisible();
    await expect(page.getByTestId('journal-view')).toContainText(title);
    for (const toolId of ['page-toolbar', 'page-add-text', 'journal-save', 'journal-delete']) {
      await expect(page.getByTestId(toolId)).toHaveCount(0);
    }
    const discardedTitle = `${prefix} discarded title`;
    await page.getByTestId('journal-view-edit').click();
    await page.getByTestId('journal-title').fill(discardedTitle);
    await page.getByTestId('journal-entry-back').click();
    await expect(page.getByTestId('journal-view')).toContainText(title);
    await expect(page.getByTestId('journal-view')).not.toContainText(discardedTitle);

    await page.getByTestId('journal-view-edit').click();
    await expect(page.locator('[data-testid^="page-item-"]')).toHaveCount(2);
    await expect(page.locator('[data-testid^="page-item-"]').filter({ hasText: editedText })).toHaveCount(1);
    await expect(page.locator('[data-testid^="page-item-"][aria-label^="Sticker:"]')).toHaveCount(1);

    const updatedTitle = `${prefix} updated title`;
    await page.getByTestId('journal-title').fill(updatedTitle);
    await page.getByTestId('journal-save').getByRole('button').click();
    await expect(visibleText('Entry updated.')).toBeVisible();
    row = page.getByTestId(`journal-entry-${entryId}`);
    await expect(row).toBeVisible();
    await expect(row).toContainText(updatedTitle);

    await row.click();
    await expect(page.getByTestId('journal-view')).toBeVisible();
    await page.getByTestId('journal-view-edit').click();
    await page.getByTestId('journal-delete').click();
    await page.getByTestId('journal-delete-yes').click();
    await expect(visibleText('Entry deleted.')).toBeVisible();
    await expect(page.getByTestId(`journal-entry-${entryId}`)).toHaveCount(0);

    await page.getByTestId('journal-back').click();
    await page.getByTestId('mind-reflect').click();
    await page.getByTestId('reflect-start').click();
    for (let question = 0; question < 5; question++) await page.getByTestId('reflect-answer-sometimes').click();
    await expect(page.getByTestId('reflect-result')).toBeVisible();
    await page.getByTestId('reflect-journal').click();
    await expect(page.getByTestId('journal-form')).toBeVisible();
    await expect(page.getByTestId('journal-title')).toBeVisible();
  } finally {
    const { client, userId } = await testClient();
    try {
      const { data, error } = await client.from('journal_entries').select('id,body').eq('user_id', userId).like('body', `${prefix}%`);
      if (error) throw new Error('Could not find Journal test rows for cleanup.');
      for (const entry of data ?? []) {
        const removed = await client.from('journal_entries').delete().eq('id', entry.id).eq('user_id', userId);
        if (removed.error) throw new Error('Could not clean up a Journal test row.');
      }
      const remaining = await client.from('journal_entries').select('id').eq('user_id', userId).like('body', `${prefix}%`);
      if (remaining.error || (remaining.data?.length ?? 0) > 0) throw new Error('Journal test cleanup left rows behind.');
    } finally { await client.auth.signOut(); }
  }
});

test('long legacy entry expands the read page and shows its final words', async ({ page }) => {
  const id = '11111111-1111-4111-8111-111111111111';
  const body = `${'Long journal entry text. '.repeat(120)}The final legacy words are still visible.`;
  const row = {
    id, user_id: '22222222-2222-4222-8222-222222222222', entry_at: '2026-12-08',
    title: 'Long legacy entry', body, category: 'health', category_label: null, stickers: [], layout: null,
    created_at: '2026-12-08T00:00:00Z', updated_at: '2026-12-08T00:00:00Z',
  };
  await page.route('**/rest/v1/journal_entries**', async (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    const single = new URL(route.request().url()).searchParams.has('id');
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(single ? row : [row]) });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByRole('textbox', { name: 'Password' }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('tab', { name: 'Wellbeing' }).click();
  await page.getByTestId('mind-journal').click();
  const entry = page.getByTestId(`journal-entry-${id}`);
  await expect(entry).toBeVisible();
  await entry.click();
  await expect(page.getByTestId('journal-view-page')).toBeVisible();
  const pageElement = page.getByTestId('journal-view-page');
  await expect(pageElement.getByText('The final legacy words are still visible.')).toBeVisible();
  const bounds = await pageElement.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.height).toBeGreaterThan(1.5 * bounds!.width);
});
