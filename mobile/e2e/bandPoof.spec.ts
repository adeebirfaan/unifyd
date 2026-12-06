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
    // The white Unifyd mark sits at the band's top left, above and left of the title (2026-12-06).
    const logo = (await band.getByTestId('band-logo').boundingBox())!;
    expect(logo.x).toBeLessThan(title.x);
    expect(logo.y + logo.height).toBeLessThanOrEqual(title.y + 1);
    expect(await poof.evaluate((node) => node.getAnimations({ subtree: true }).length)).toBe(0);
    // The streak chip (count only) sits under the title on Finance and Studies; never on Wellbeing. The band is one height on every page.
    if (tab === 'Wellbeing') await expect(band.getByTestId('band-streak-chip')).toHaveCount(0);
    else {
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
