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

test('Finance, Studies and Wellbeing show Poof outlined in white beside the title, and tapping Poof opens the chat', async ({ page }) => {
  await signIn(page);
  for (const tab of ['Finance', 'Studies', 'Wellbeing']) {
    await page.getByRole('tab', { name: tab }).click();
    const band = page.getByTestId('brand-band').filter({ visible: true }).filter({ has: page.getByRole('heading', { name: tab, exact: true }) });
    const poof = band.getByTestId('band-poof');
    await expect(poof, `${tab} shows Poof`).toBeVisible();
    await expect(poof).toHaveAttribute('aria-label', 'Chat with Poof');
    // Eight white silhouettes behind the artwork make the outline; the artwork itself is drawn once, on top.
    expect(await poof.locator('img').count()).toBe(9);
    // Poof sits at the right of the title, inside the band.
    const title = (await band.getByRole('heading', { name: tab, exact: true }).boundingBox())!;
    const box = (await poof.boundingBox())!;
    const bandBox = (await band.boundingBox())!;
    expect(box.x).toBeGreaterThan(title.x + title.width);
    expect(box.height).toBeGreaterThanOrEqual(96);
    expect(box.y + box.height).toBeLessThanOrEqual(bandBox.y + bandBox.height);
  }

  const poof = page.getByTestId('brand-band').filter({ visible: true }).filter({ has: page.getByRole('heading', { name: 'Wellbeing', exact: true }) }).getByTestId('band-poof');
  await poof.click();
  await expect(page.getByTestId('poof-assistant').filter({ visible: true })).toBeVisible();
  await page.getByTestId('poof-close').filter({ visible: true }).click();
  await expect(page.getByTestId('poof-assistant').filter({ visible: true })).toHaveCount(0);
});
