import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const email = process.env.E2E_TEST_EMAIL!;
const password = process.env.E2E_TEST_PASSWORD!;
const zone = 'Asia/Kuala_Lumpur';
const DAY = 86_400_000;
const localDate = (date: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
/** Noon in Kuala Lumpur, `back` days ago: safe from midnight edges. */
const noon = (back: number) => `${localDate(new Date(Date.now() - back * DAY))}T12:00:00+08:00`;
const today = localDate(new Date());
// Monday = 0 … Sunday = 6, in Kuala Lumpur.
const weekdayIndex = (['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const).indexOf(new Intl.DateTimeFormat('en-US', { timeZone: zone, weekday: 'short' }).format(new Date()) as 'Mon');

type Activity = { expenses?: number[]; moods?: number[]; tasks?: number[]; focus?: number[] };

// Replaces only the streak loader's timestamp selections; Home's other queries pass through.
async function mockActivity(page: Page, activity: Activity) {
  const rows = (backs: number[] | undefined, column: string) => (backs ?? []).map((back) => ({ [column]: noon(back) }));
  const sources: [string, string, unknown[]][] = [
    ['expenses', 'created_at', rows(activity.expenses, 'created_at')],
    ['mood_entries', 'recorded_at', rows(activity.moods, 'recorded_at')],
    ['tasks', 'completed_at', rows(activity.tasks, 'completed_at')],
    ['focus_sessions', 'ended_at', rows(activity.focus, 'ended_at')],
  ];
  for (const [table, select, body] of sources) {
    await page.route(`**/rest/v1/${table}?*`, async (route) => {
      const url = new URL(route.request().url());
      if (route.request().method() !== 'GET' || url.searchParams.get('select') !== select) return route.continue();
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    });
  }
}

async function signIn(page: Page) {
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByRole('textbox', { name: 'Password' }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('YOUR OVERVIEW')).toBeVisible();
}

const strip = (page: Page) => page.getByTestId('home-streak').filter({ visible: true });
const chip = (page: Page) => page.getByTestId('home-streak-chip').filter({ visible: true });
const top = async (page: Page, id: string) => (await page.getByTestId(id).filter({ visible: true }).first().boundingBox())!;
/** Opens the folded strip from its chip and waits until the sheet has moved below it. */
async function openStrip(page: Page) {
  await chip(page).click();
  await expect.poll(async () => (await top(page, 'home-sheet')).y - ((await top(page, 'home-streak')).y + (await top(page, 'home-streak')).height)).toBeGreaterThanOrEqual(0);
}

test('the strip in the band counts any of the four activities, marks this week, and says today counts', async ({ page }) => {
  // Three days in a row from three different sources; one older day after a gap does not join the run.
  await mockActivity(page, { expenses: [0], moods: [1], tasks: [2], focus: [5] });
  await signIn(page);
  const thisWeek = [0, 1, 2, 5].filter((back) => back <= weekdayIndex).length;
  await expect(strip(page)).toHaveAttribute('aria-label', `3-day streak. ${thisWeek} of 7 days this week. Opens your streak calendar.`);
  await expect(strip(page)).toContainText('Today counts. Nice work.');
  await openStrip(page);
  const box = (await strip(page).boundingBox())!;
  const greeting = (await page.getByText(/^Good (morning|afternoon|evening),/).boundingBox())!;
  expect(box.y).toBeGreaterThan(greeting.y + greeting.height - 1);
  await expect(page.getByTestId('home-streak-milestone')).toHaveCount(0);
});

test('by default the sheet covers the strip, leaving the flame and count under the greeting; the chip and handle open and fold it', async ({ page }) => {
  await mockActivity(page, { expenses: [0], moods: [1], tasks: [2] });
  await signIn(page);
  // The flame is an icon-font glyph on web, so only the end of the text is the count.
  await expect(chip(page)).toHaveText(/3$/);
  await expect(chip(page)).toHaveAttribute('aria-label', '3-day streak. Shows this week.');
  // Folded: the chip sits under the greeting, lined up with it, and the sheet starts just below the chip, over the strip.
  await expect.poll(async () => (await top(page, 'home-sheet')).y).toBeLessThan((await top(page, 'home-streak')).y + 56);
  const greeting = (await page.getByText(/^Good (morning|afternoon|evening),/).boundingBox())!;
  const chipBox = (await chip(page).boundingBox())!;
  expect(chipBox.y).toBeGreaterThan(greeting.y + greeting.height - 1);
  expect(Math.abs(chipBox.x - greeting.x)).toBeLessThan(2);
  expect((await top(page, 'home-sheet')).y).toBeGreaterThanOrEqual(chipBox.y + chipBox.height);
  await expect(page.getByTestId('home-sheet-handle')).toHaveAttribute('aria-label', 'Show your streak week');

  await openStrip(page);
  await expect(page.getByTestId('home-sheet-handle')).toHaveAttribute('aria-label', 'Hide your streak week');
  await page.getByTestId('home-sheet-handle').click();
  await expect.poll(async () => (await top(page, 'home-sheet')).y).toBeLessThan((await top(page, 'home-streak')).y + 56);
});

test('with nothing logged the strip invites a start; yesterday alone keeps the streak with a gentle nudge', async ({ page }) => {
  await mockActivity(page, {});
  await signIn(page);
  await expect(strip(page)).toContainText('Start a streak today');
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await mockActivity(page, { moods: [1] });
  await page.reload();
  await expect(strip(page)).toContainText('1-day streak');
  await expect(strip(page)).toContainText('Log anything today to add a day');
  await expect(strip(page)).not.toContainText(/lost|broke/i);
});

test('reaching 7 days shows Poof celebrating once; Close hides it for good', async ({ page }) => {
  await mockActivity(page, { expenses: [0, 1, 2, 3, 4, 5, 6] });
  await signIn(page);
  const card = page.getByTestId('home-streak-milestone').filter({ visible: true });
  await expect(card).toContainText('7 days in a row!');
  await expect(card.getByTestId('home-streak-poof')).toHaveCount(1);
  await page.getByTestId('home-streak-milestone-close').filter({ visible: true }).click();
  await expect(page.getByTestId('home-streak-milestone')).toHaveCount(0);
  await page.reload();
  await expect(strip(page)).toContainText('7-day streak');
  await expect(page.getByTestId('home-streak-milestone')).toHaveCount(0);
});

test('scrolling past the folded line moves the whole page: the header and the sheet go up together and no card is cut', async ({ page }) => {
  await mockActivity(page, { expenses: [0], moods: [1] });
  await signIn(page);
  await expect(chip(page)).toBeVisible();
  const gap = async () => (await top(page, 'home-sheet')).y - (await chip(page).boundingBox())!.y;
  const before = await gap();
  await page.getByTestId('home-scroll').filter({ visible: true }).first().evaluate((el) => { el.scrollTop = 5000; });
  await page.waitForTimeout(400);
  // The sheet keeps its place under the chip (they move as one), and its cards stay below the handle.
  expect(Math.abs((await gap()) - before)).toBeLessThan(2);
  const handle = await top(page, 'home-sheet-handle');
  expect((await top(page, 'deck-card-overview')).y).toBeGreaterThanOrEqual(handle.y + handle.height - 1);
});

test('a swipe that starts with the strip open stops where the strip is covered; the cards never slide under the sheet edge', async ({ page }) => {
  await mockActivity(page, { expenses: [0], moods: [1] });
  await signIn(page);
  await expect(chip(page)).toBeVisible();
  const folded = (await top(page, 'home-sheet')).y;
  await openStrip(page);
  // As far as it goes from open (a hard fling): the page is capped at the folded line.
  await page.getByTestId('home-scroll').filter({ visible: true }).first().evaluate((el) => { el.scrollTop = 5000; });
  await page.waitForTimeout(400);
  expect(Math.abs((await top(page, 'home-sheet')).y - folded)).toBeLessThan(4);
  const handle = await top(page, 'home-sheet-handle');
  expect((await top(page, 'deck-card-overview')).y).toBeGreaterThanOrEqual(handle.y + handle.height - 1);
});

test('the streak screen shows the count, longest run, next milestone and a month calendar with bounded arrows', async ({ page }) => {
  await mockActivity(page, { expenses: [0], moods: [1], tasks: [2], focus: [10, 11, 12, 13] });
  await signIn(page);
  await openStrip(page);
  await strip(page).click();
  await expect(page).toHaveURL(/\/streak/);
  await expect(page.getByTestId('streak-count')).toHaveText('3');
  await expect(page.getByTestId('streak-longest')).toHaveText('Longest: 4 days');
  await expect(page.getByTestId('streak-next')).toHaveText('4 more days to reach 7');

  const month = today.slice(0, 7);
  const inMonth = [0, 1, 2, 10, 11, 12, 13].filter((back) => noon(back).startsWith(month)).length;
  await expect(page.getByTestId('streak-month-count')).toHaveText(`Days logged: ${inMonth}`);
  await expect(page.getByTestId('streak-day-active')).toHaveCount(inMonth);
  await expect(page.getByTestId('streak-next-month')).toBeDisabled();
  await page.getByTestId('streak-prev').click();
  const previous = new Date(new Date(`${month}-01T12:00:00+08:00`).getTime() - 2 * DAY).toLocaleDateString('en-MY', { month: 'long', year: 'numeric', timeZone: zone });
  await expect(page.getByTestId('streak-calendar')).toContainText(previous);
  await expect(page.getByTestId('streak-next-month')).toBeEnabled();
  await expect(page.getByTestId('streak-counts')).toContainText('Finish a Focus round');
});
