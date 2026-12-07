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

test('Finance, Studies and Wellbeing show a still, tilted Poof peeking in at the band edge; Finance and Studies show the streak chip; tapping Poof opens the chat', async ({ page }) => {
  await signIn(page);
  const heights: number[] = [];
  for (const tab of ['Finance', 'Studies', 'Wellbeing']) {
    await page.getByRole('tab', { name: tab }).click();
    const band = page.getByTestId('brand-band').filter({ visible: true }).filter({ has: page.getByRole('heading', { name: tab, exact: true }) });
    const poof = band.getByTestId('band-poof');
    await expect(poof, `${tab} shows Poof`).toBeVisible();
    await expect(poof).toHaveAttribute('aria-label', 'Chat with Poof');
    // Eight white silhouettes behind the artwork make the outline; the artwork itself is drawn once, on top.
    expect(await poof.locator('img').count()).toBe(9);
    // Poof peeks in past the band's right edge (the band clips it) and right of the title, with no float or other motion.
    const title = (await band.getByRole('heading', { name: tab, exact: true }).boundingBox())!;
    const box = (await poof.boundingBox())!;
    const bandBox = (await band.boundingBox())!;
    expect(box.x).toBeGreaterThan(title.x + title.width);
    expect(box.height).toBeGreaterThanOrEqual(120);
    expect(box.x + box.width).toBeGreaterThan(bandBox.x + bandBox.width);
    expect(box.y).toBeGreaterThan(bandBox.y);
    expect(await band.evaluate((node) => getComputedStyle(node).overflow)).toBe('hidden');
    // The white Unifyd mark sits above the title on the same left edge.
    const logo = (await band.getByTestId('band-logo').boundingBox())!;
    expect(Math.abs(logo.x - title.x)).toBeLessThanOrEqual(1);
    expect(logo.y + logo.height).toBeLessThanOrEqual(title.y + 1);
    expect(await poof.evaluate((node) => node.getAnimations({ subtree: true }).length)).toBe(0);
    const moments = band.getByTestId('band-moments-chip');
    if (tab === 'Wellbeing') {
      await expect(band.getByTestId('band-streak-chip')).toHaveCount(0);
      await expect(moments).toHaveAccessibleName('Moments');
      const chip = (await moments.boundingBox())!;
      expect(chip.y).toBeGreaterThan(title.y + title.height);
      expect(chip.x + chip.width).toBeLessThan(box.x);
    } else {
      await expect(moments).toHaveCount(0);
      await expect(band.getByTestId('band-streak-chip')).toBeVisible();
      expect((await band.getByTestId('band-streak-chip').boundingBox())!.x).toBeLessThan(box.x);
    }
    heights.push(bandBox.height);
  }

  expect(new Set(heights).size).toBe(1);

  // The chip opens the streak page.
  await page.getByRole('tab', { name: 'Studies' }).click();
  await page.getByTestId('brand-band').filter({ visible: true }).filter({ has: page.getByRole('heading', { name: 'Studies', exact: true }) }).getByTestId('band-streak-chip').click();
  await expect(page).toHaveURL(/\/streak/);
  await page.goBack();
  await page.getByRole('tab', { name: 'Wellbeing' }).click();

  const poof = page.getByTestId('brand-band').filter({ visible: true }).filter({ has: page.getByRole('heading', { name: 'Wellbeing', exact: true }) }).getByTestId('band-poof');
  await poof.click();
  await expect(page.getByTestId('poof-assistant').filter({ visible: true })).toBeVisible();
  await page.getByTestId('poof-close').filter({ visible: true }).click();
  await expect(page.getByTestId('poof-assistant').filter({ visible: true })).toHaveCount(0);
});

test('Wellbeing Moments rotate the quote daily, save once per local day, and preserve older hearts', async ({ page }) => {
  await page.clock.setFixedTime(new Date());
  await signIn(page);
  await page.getByRole('tab', { name: 'Wellbeing' }).click();
  await expect(page).toHaveURL(/\/mind$/);
  const chip = page.getByRole('button', { name: 'Moments', exact: true });
  const sheet = page.getByTestId('moments-sheet');
  const quote = sheet.getByTestId('moments-quote');
  const writes: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/rest/v1/') && request.method() !== 'GET') writes.push(request.method());
  });

  await chip.click();
  await expect(quote).toBeVisible();
  const firstQuote = await quote.innerText();
  expect(firstQuote).not.toBe('');
  await expect(sheet.getByText('Your first heart goes here.')).toBeVisible();
  await sheet.getByRole('button', { name: 'Close Moments' }).click();
  await expect(sheet).toBeHidden();

  await chip.click();
  await expect(sheet.getByText('Your first heart goes here.')).toBeVisible();
  await sheet.getByRole('button', { name: 'Save moment' }).click();
  await expect(sheet.getByRole('alert')).toHaveText('Moment saved.');
  await expect(sheet.getByText('1 moment for yourself')).toBeVisible();
  await sheet.getByRole('button', { name: 'Done' }).click();
  await expect(sheet).toBeHidden();

  await page.reload();
  await chip.click();
  await expect(quote).toHaveText(firstQuote);
  await expect(sheet.getByText('1 moment for yourself')).toBeVisible();
  await expect(sheet.getByText('You’ve saved a moment today.')).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Save moment' })).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Done' }).click();
  await expect(sheet).toBeHidden();

  const tomorrow = await page.evaluate(() => {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    return date.getTime();
  });
  await page.clock.setFixedTime(tomorrow);
  await chip.click();
  await expect(quote).toBeVisible();
  await expect(quote).not.toHaveText(firstQuote);
  await sheet.getByRole('button', { name: 'Save moment' }).click();
  await expect(sheet.getByText('2 moments for yourself')).toBeVisible();
  await sheet.getByRole('button', { name: 'Done' }).click();
  await expect(sheet).toBeHidden();

  // Older versions kept just a total, with no dates to reconcile.
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((item) => /^unifyd:wellbeing-moments:.+:\d{4}-\d{2}-\d{2}$/.test(item));
    if (!key) throw new Error('Saved Moments key is missing');
    localStorage.setItem(key.slice(0, key.lastIndexOf(':')), '3');
  });
  await chip.click();
  await expect(sheet.getByText('5 moments for yourself')).toBeVisible();
  await expect(chip).toHaveText(/Moments$/);
  expect(writes).toEqual([]);
});
