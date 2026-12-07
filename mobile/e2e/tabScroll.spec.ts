import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const email = process.env.E2E_TEST_EMAIL!;
const password = process.env.E2E_TEST_PASSWORD!;

async function signIn(page: Page) {
  await page.route('**/api/insights/generate', (route) => route.abort());
  await page.route('**/api/poof/chat', (route) => route.abort());
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByRole('textbox', { name: 'Password' }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('YOUR OVERVIEW')).toBeVisible();
}

/** The scroll area that holds the Studies heading (web keeps other tabs in the page, so find it from the heading) and its offset. */
const pageScroll = (page: Page, set?: number) => page.getByRole('heading', { name: 'Studies', exact: true }).filter({ visible: true }).evaluate((heading, value) => {
  let el: HTMLElement | null = heading as HTMLElement;
  while (el && !(/(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight)) el = el.parentElement;
  if (!el) return -1;
  if (value !== undefined) el.scrollTop = value;
  return el.scrollTop;
}, set);

test('switching to another tab puts the page back at its top; opening a screen on top keeps the place', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 });
  await signIn(page);
  await page.getByRole('tab', { name: 'Studies' }).click();
  await expect(page.getByRole('heading', { name: 'Studies', exact: true })).toBeVisible();
  await page.waitForTimeout(500);
  expect(await pageScroll(page, 300)).toBeGreaterThan(100);

  // Away to Finance and back: Studies starts from the top again.
  await page.getByRole('tab', { name: 'Finance' }).click();
  await expect(page.getByRole('heading', { name: 'Finance', exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Studies' }).click();
  await expect(page.getByRole('heading', { name: 'Studies', exact: true })).toBeVisible();
  await expect.poll(() => pageScroll(page)).toBe(0);

  // A screen opened on top (Add task) keeps the place when it closes.
  await pageScroll(page, 300);
  const addTask = page.getByTestId('planner-quick-add').filter({ visible: true });
  await addTask.scrollIntoViewIfNeeded();
  const kept = await pageScroll(page);
  expect(kept).toBeGreaterThan(100);
  await addTask.click();
  await expect(page).toHaveURL(/\/add-task/);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Studies', exact: true })).toBeVisible();
  await page.waitForTimeout(300);
  expect(Math.abs((await pageScroll(page)) - kept)).toBeLessThan(2);
});
