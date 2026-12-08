import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function signIn(page: Page) {
  await page.route('**/api/insights/generate', (route) => route.abort());
  await page.route('**/api/poof/chat', (route) => route.abort());
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Email' }).fill(process.env.E2E_TEST_EMAIL!);
  await page.getByRole('textbox', { name: 'Password' }).fill(process.env.E2E_TEST_PASSWORD!);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('YOUR OVERVIEW')).toBeVisible();
}

test('the Home logo replays the four-page welcome tour, ending with Poof; Done returns Home and Skip closes it', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  await page.getByRole('button', { name: 'Unifyd, open the welcome tour' }).click();
  const tour = page.getByTestId('welcome-tour');
  await expect(tour).toBeVisible();
  // Four pages since 2026-12-08: Studies and Wellbeing share one; privacy is a line on Poof's page.
  const titles = ['Your student life,', 'Money without', 'Study well,', 'Meet Poof,'];
  const buttons = ['Get started', 'Next', 'Next', 'Done'];
  for (let index = 0; index < titles.length; index++) {
    await expect(tour.getByLabel(`Page ${index + 1} of 4`)).toBeVisible();
    await expect(tour.getByRole('heading', { name: new RegExp(`^${titles[index]}`) })).toBeVisible();
    await expect(page.getByTestId('welcome-next')).toHaveAccessibleName(buttons[index]!);
    if (index < titles.length - 1) await page.getByTestId('welcome-next').click();
  }
  await expect(page.getByText("Hi, I'm Poof!")).toBeVisible();
  await expect(page.getByTestId('welcome-page-poof')).toContainText('only you can see them');
  await expect(page.getByTestId('welcome-skip')).toHaveCount(0);
  await page.getByTestId('welcome-next').click();
  await expect(page.getByText('YOUR OVERVIEW')).toBeVisible();
  await expect(tour).toHaveCount(0);

  // Skip on the first page closes the tour too.
  await page.getByRole('button', { name: 'Unifyd, open the welcome tour' }).click();
  await page.getByTestId('welcome-skip').click();
  await expect(page.getByText('YOUR OVERVIEW')).toBeVisible();
});
