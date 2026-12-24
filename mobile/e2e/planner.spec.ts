import { expect, test } from '@playwright/test';
import { testClient } from './test-client';

const email = process.env.E2E_TEST_EMAIL!;
const password = process.env.E2E_TEST_PASSWORD!;
const prefix = `E2E Planner ${Date.now()} ${Math.random().toString(36).slice(2, 8)}`;

async function cleanup() {
  const { client, userId } = await testClient();
  try {
    const { data, error } = await client.from('tasks').select('id,title').eq('user_id', userId).like('title', `${prefix}%`);
    if (error) throw new Error('Could not list Planner test tasks for cleanup.');
    for (const row of data ?? []) {
      if (!row.title.startsWith(prefix)) continue;
      const deleted = await client.from('tasks').delete().eq('id', row.id).eq('user_id', userId).select('id').maybeSingle();
      if (deleted.error || !deleted.data) throw new Error('Could not clean up Planner test task.');
    }
  } finally { await client.auth.signOut(); }
}

test('student can create, edit, complete, reopen, and delete an owned task', async ({ page }) => {
  try {
    await page.goto('/');
    await page.getByRole('textbox', { name: 'Email' }).fill(email);
    await page.getByRole('textbox', { name: 'Password' }).fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('tab', { name: 'Studies' })).toBeVisible();
    await page.getByRole('tab', { name: 'Studies' }).click();
    await expect(page.getByRole('heading', { name: 'Studies', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Add task' }).click();
    await page.getByRole('button', { name: 'Save task' }).click();
    await expect(page.getByText('Enter a task title.')).toBeVisible();
    await expect(page.getByText('Enter a subject.')).toBeVisible();
    await page.getByRole('textbox', { name: 'Title' }).fill(`${prefix} original`);
    await page.getByRole('textbox', { name: 'Subject' }).fill('E2E subject');
    // The note sits behind "Add a note" (task form polish, 2026-12-06).
    await page.getByTestId('task-add-note').click();
    await page.getByRole('textbox', { name: 'Description (optional)' }).fill('E2E description');
    await page.getByRole('button', { name: 'Save task' }).click();
    await expect(page.getByText(`${prefix} original`)).toBeVisible();
    await page.getByRole('button', { name: `Open task ${prefix} original` }).click();
    await expect(page.getByText('E2E description')).toBeVisible();
    await page.getByRole('button', { name: 'Edit task' }).click();
    await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue(`${prefix} original`);
    await page.getByRole('textbox', { name: 'Title' }).fill(`${prefix} edited`);
    await page.getByRole('textbox', { name: 'Subject' }).fill('Updated E2E subject');
    // Priority is three radio tiles and Status radio chips (shown only when editing).
    await expect(page.getByRole('radio', { name: 'Medium', exact: true })).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('radio', { name: 'High', exact: true }).click();
    await expect(page.getByRole('radio', { name: 'Pending', exact: true })).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('radio', { name: 'Ongoing', exact: true }).click();
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText(`${prefix} edited`)).toBeVisible();
    await page.getByRole('button', { name: `Complete task ${prefix} edited` }).click();
    // A completed task leaves Priority tasks; All tasks lists it under Completed, where it can be reopened.
    await expect(page.getByRole('button', { name: `Complete task ${prefix} edited` })).toHaveCount(0);
    await page.getByTestId('view-all-tasks').filter({ visible: true }).click();
    const sheet = page.getByTestId('all-tasks-sheet');
    // Completed can start folded; a search opens every group with a match.
    await sheet.getByTestId('all-tasks-search').fill(prefix);
    await sheet.getByRole('button', { name: `Reopen task ${prefix} edited` }).click();
    await expect(sheet.getByRole('button', { name: `Complete task ${prefix} edited` })).toBeVisible();
    await sheet.getByRole('button', { name: `Open task ${prefix} edited` }).click();
    await page.getByRole('button', { name: 'Delete task' }).click();
    const dialog = page.getByTestId('task-delete-dialog');
    await expect(dialog.getByText(`Delete “${prefix} edited”? This cannot be undone.`)).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    // The Planner row stays mounted beneath the detail screen; the detail title is the last exact match.
    await expect(page.getByText(`${prefix} edited`, { exact: true }).last()).toBeVisible();
    await expect(page.getByText(`Delete “${prefix} edited”? This cannot be undone.`)).toHaveCount(0);
    await page.getByRole('button', { name: 'Delete task' }).click();
    await dialog.getByRole('button', { name: 'Delete task' }).click();
    // An earlier Planner instance can stay hidden in the web stack; only visible rows matter.
    await expect(page.getByText(`${prefix} edited`).locator('visible=true')).toHaveCount(0);
  } finally { await cleanup(); }
});
