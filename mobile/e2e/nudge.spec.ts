import { expect, test } from '@playwright/test';
import type { Page, Route } from '@playwright/test';

const email = process.env.E2E_TEST_EMAIL!;
const password = process.env.E2E_TEST_PASSWORD!;
const localDate = (date: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
const today = localDate(new Date());
const now = Date.now();
const moodsToday = [{ mood_level: 4, stress_level: 3, recorded_at: new Date(now - 60_000).toISOString() }];
const fixtures = (overrides: Partial<Record<'budgets' | 'expenses' | 'tasks' | 'mood_entries', unknown[]>> = {}) => ({
  budgets: [] as unknown[], expenses: [] as unknown[], tasks: [] as unknown[], mood_entries: moodsToday as unknown[], ...overrides,
});

async function mockData(page: Page, data: ReturnType<typeof fixtures>) {
  for (const table of Object.keys(data)) {
    await page.route(`**/rest/v1/${table}*`, async (route: Route) => {
      if (route.request().method() !== 'GET') return route.continue();
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data[table as keyof typeof data]) });
    });
  }
}

async function signIn(page: Page, data = fixtures()) {
  await mockData(page, data);
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByRole('textbox', { name: 'Password' }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('YOUR OVERVIEW')).toBeVisible();
}

const pending = (title: string, hours: number) => ({ title, subject: 'E2E', deadline: new Date(now + hours * 3_600_000).toISOString(), status: 'pending', completed_at: null });

test('busy week with high stress shows Poof breathing action', async ({ page }) => {
  await signIn(page, fixtures({
    tasks: [pending('Stress due one', 24), pending('Stress due two', 48), pending('Stress due three', 72)],
    mood_entries: [
      { mood_level: 4, stress_level: 4, recorded_at: new Date(now - 60_000).toISOString() },
      { mood_level: 4, stress_level: 5, recorded_at: new Date(now - 24 * 3_600_000).toISOString() },
    ],
  }));
  await page.getByRole('tab', { name: 'Wellbeing' }).click();
  const nudge = page.getByTestId('mind-nudge');
  await expect(nudge).toBeVisible();
  await expect(nudge.getByText('A full week', { exact: true }).locator('visible=true').first()).toBeVisible();
  await expect(nudge.getByText('Breathe with Poof', { exact: true }).locator('visible=true').first()).toBeVisible();
  await nudge.getByTestId('mind-nudge-open').click();
  await expect(page).toHaveURL(/\/breathing/);
});

test('overdue nudge appears on Home and Not now hides it across tabs for the day', async ({ page }) => {
  await signIn(page, fixtures({ tasks: [pending('Overdue item', -1)] }));
  const nudge = page.getByTestId('home-nudge');
  await expect(nudge).toBeVisible();
  await expect(nudge.getByText('A task is waiting', { exact: true }).locator('visible=true').first()).toBeVisible();
  await expect(nudge.getByText('Open Studies', { exact: true }).locator('visible=true').first()).toBeVisible();
  await nudge.getByTestId('home-nudge-dismiss').click();
  await expect(nudge).toHaveCount(0);
  await page.getByRole('tab', { name: 'Wellbeing' }).click();
  await expect(page.getByTestId('mind-nudge')).toHaveCount(0);
});

test('four due-soon tasks show a busy nudge on Wellbeing and open Studies', async ({ page }) => {
  await signIn(page, fixtures({ tasks: [pending('Due one', 24), pending('Due two', 48), pending('Due three', 72), pending('Due four', 120)] }));
  await page.getByRole('tab', { name: 'Wellbeing' }).click();
  const nudge = page.getByTestId('mind-nudge');
  await expect(nudge).toBeVisible();
  await expect(nudge.getByText('A busy week', { exact: true }).locator('visible=true').first()).toBeVisible();
  await expect(nudge.getByText(/4 tasks are due/).locator('visible=true').first()).toBeVisible();
  await nudge.getByTestId('mind-nudge-open').click();
  await expect(page).toHaveURL(/\/planner/);
  await expect(page.getByRole('tab', { name: 'Studies' })).toHaveAttribute('aria-selected', 'true');
});

test('budget nudges distinguish nearly used and exceeded budgets', async ({ page }) => {
  await signIn(page, fixtures({ budgets: [{ amount: '100.00' }], expenses: [{ amount: '85.00', category: 'food', expense_date: today }] }));
  await page.getByRole('tab', { name: 'Wellbeing' }).click();
  const near = page.getByTestId('mind-nudge');
  await expect(near).toBeVisible();
  await expect(near.getByText('Budget check', { exact: true }).locator('visible=true').first()).toBeVisible();
  await expect(near.getByText(/You have used 85%/).locator('visible=true').first()).toBeVisible();
});

test('over-budget nudge says the budget was exceeded', async ({ page }) => {
  await signIn(page, fixtures({ budgets: [{ amount: '100.00' }], expenses: [{ amount: '110.00', category: 'food', expense_date: today }] }));
  await page.getByRole('tab', { name: 'Wellbeing' }).click();
  const nudge = page.getByTestId('mind-nudge');
  await expect(nudge).toBeVisible();
  await expect(nudge.getByText('Budget check', { exact: true }).locator('visible=true').first()).toBeVisible();
  await expect(nudge.getByText(/went past the budget/).locator('visible=true').first()).toBeVisible();
});

test('quiet week with small spending has no nudge', async ({ page }) => {
  await signIn(page, fixtures({ budgets: [{ amount: '500.00' }], expenses: [{ amount: '10.00', category: 'food', expense_date: today }] }));
  await expect(page.getByTestId('home-nudge')).toHaveCount(0);
  await page.getByRole('tab', { name: 'Wellbeing' }).click();
  await expect(page.getByTestId('mind-nudge')).toHaveCount(0);
});

test('busy-week nudge title is translated to Malay', async ({ page }) => {
  await signIn(page, fixtures({ tasks: [pending('Malay due one', 24), pending('Malay due two', 48), pending('Malay due three', 72)] }));
  await page.getByRole('button', { name: 'Open profile' }).click();
  await page.getByRole('button', { name: 'Profile settings' }).click();
  const language = page.getByRole('button', { name: /^Language:/ });
  await language.click();
  await page.getByRole('radio', { name: 'Bahasa Melayu' }).click();
  await expect(page.getByText('Tetapan', { exact: true }).locator('visible=true').first()).toBeVisible();
  await page.getByRole('button', { name: 'Kembali ke profil' }).click();
  await page.getByRole('button', { name: 'Kembali' }).click();
  await page.getByRole('tab', { name: 'Minda' }).click();
  await expect(page.getByTestId('mind-nudge').getByText('Minggu yang sibuk', { exact: true }).locator('visible=true').first()).toBeVisible();

  // Restore the shared test account's language after exercising the Malay translation.
  await page.getByRole('tab', { name: 'Utama' }).click();
  await page.getByRole('button', { name: 'Buka profil' }).click();
  await page.getByRole('button', { name: 'Tetapan profil' }).click();
  await page.getByRole('button', { name: /^Bahasa:/ }).click();
  await page.getByRole('radio', { name: 'English' }).click();
  await expect(page.getByText('Settings', { exact: true }).locator('visible=true').first()).toBeVisible();
});
