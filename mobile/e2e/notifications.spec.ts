import { expect, test } from '@playwright/test';
import type { Page, Route } from '@playwright/test';

const email = process.env.E2E_TEST_EMAIL!;
const password = process.env.E2E_TEST_PASSWORD!;
const zone = 'Asia/Kuala_Lumpur';
const HOUR = 3_600_000;
const localDate = (date: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
const at = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();
const today = localDate(new Date());

type Data = { tasks: unknown[]; subscriptions: unknown[]; budgets?: { monthly: string | null; weekly: string | null }; expenses: unknown[]; moods: unknown[] };

// Only the inbox's own selections are replaced; Home's other queries pass through to the test account.
async function mockInbox(page: Page, data: Data) {
  const reply = (route: Route, body: unknown) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  const when = async (table: string, select: string, body: (url: URL) => unknown) => page.route(`**/rest/v1/${table}?*`, async (route) => {
    const url = new URL(route.request().url());
    if (route.request().method() !== 'GET' || url.searchParams.get('select') !== select) return route.continue();
    await reply(route, body(url));
  });
  await when('tasks', 'id,title,deadline,status', () => data.tasks);
  await when('subscriptions', 'id,name,next_billing_date,reminder_days_before,is_active', () => data.subscriptions);
  await when('expenses', 'amount,expense_date', () => data.expenses);
  await when('mood_entries', 'id', () => data.moods);
  // The loader asks for this month's and this week's budgets by start date; answer with the dates it asked for.
  await when('budgets', 'amount,period_type,period_start', (url) => {
    const [month, week] = (url.searchParams.get('period_start') ?? '').replace(/^in\.\(|\)$/g, '').split(',');
    return [
      ...(data.budgets?.monthly ? [{ amount: data.budgets.monthly, period_type: 'monthly', period_start: month }] : []),
      ...(data.budgets?.weekly ? [{ amount: data.budgets.weekly, period_type: 'weekly', period_start: week }] : []),
    ];
  });
}

async function signIn(page: Page) {
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByRole('textbox', { name: 'Password' }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('YOUR OVERVIEW')).toBeVisible();
}

const bell = (page: Page) => page.getByTestId('home-notifications').filter({ visible: true });
const dot = (page: Page) => page.getByTestId('home-notifications-dot').filter({ visible: true });

const busy: Data = {
  tasks: [
    { id: 'n-late', title: 'E2E late essay', deadline: at(-2), status: 'pending' },
    { id: 'n-soon', title: 'E2E lab report', deadline: at(20), status: 'ongoing' },
    { id: 'n-far', title: 'E2E far project', deadline: at(200), status: 'pending' },
  ],
  subscriptions: [{ id: 'n-sub', name: 'E2E Music', next_billing_date: today, reminder_days_before: 1, is_active: true }],
  budgets: { monthly: '100.00', weekly: '140.00' },
  expenses: [{ amount: '120.00', expense_date: today }],
  moods: [],
};

test('the bell shows a dot for unseen items; the inbox lists them in order, marks them new once, and the dot clears', async ({ page }) => {
  await mockInbox(page, busy);
  await signIn(page);

  await expect(dot(page)).toBeVisible();
  await expect(bell(page)).toHaveAttribute('aria-label', 'Notifications, new items');
  const box = (await bell(page).boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(44);

  await bell(page).click();
  await expect(page).toHaveURL(/\/notifications/);
  const list = page.getByTestId('notifications-list');
  await expect(list).toBeVisible();
  const rows = list.locator('[data-testid^="notification-"]');
  await expect(rows).toHaveCount(6);
  // Grouped by module in a fixed order (Studies, Finance, Wellbeing), most urgent first inside each (2026-12-06).
  const kinds = await rows.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-testid')));
  expect(kinds).toEqual(['notification-taskOverdue', 'notification-taskDue', 'notification-budgetOver', 'notification-subscriptionToday', 'notification-budgetNear', 'notification-checkIn']);
  const sections = await list.locator('[data-testid^="notifications-section-"]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-testid')));
  expect(sections).toEqual(['notifications-section-studies', 'notifications-section-finance', 'notifications-section-wellbeing']);
  // Short categories start open.
  await expect(page.getByRole('button', { name: 'Studies, 2. 2 new', exact: true })).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('button', { name: 'Finance, 3. 3 new', exact: true })).toHaveAttribute('aria-expanded', 'true');
  await expect(rows.nth(0)).toHaveAttribute('aria-label', /^New\. Overdue: E2E late essay\. Due /);
  await expect(rows.nth(2)).toHaveAttribute('aria-label', 'New. Over your monthly budget. 120% used');
  await expect(rows.nth(4)).toHaveAttribute('aria-label', 'New. Weekly budget almost used. 85% used');
  // The quiet invite is never marked new.
  await expect(rows.nth(5)).toHaveAttribute('aria-label', 'How are you today? A quick check-in takes a moment.');
  await expect(list).not.toContainText('E2E far project');

  // Back on Home the dot is gone; opening again shows nothing as new.
  await page.getByRole('button', { name: 'Go back' }).filter({ visible: true }).first().click();
  await expect(bell(page)).toHaveAttribute('aria-label', 'Notifications');
  await expect(dot(page)).toHaveCount(0);
  await bell(page).click();
  await expect(page.getByTestId('notifications-list').filter({ visible: true }).locator('[data-testid^="notification-"]').first()).toHaveAttribute('aria-label', /^Overdue: E2E late essay/);
});

test('items open their screens: a budget alert opens Finance, a renewal opens Subscriptions', async ({ page }) => {
  await mockInbox(page, busy);
  await signIn(page);
  await bell(page).click();
  await page.getByTestId('notification-budgetOver').click();
  await expect(page).toHaveURL(/\/wallet/);
  await page.getByRole('tab', { name: 'Home' }).click();
  await bell(page).click();
  await page.getByTestId('notification-subscriptionToday').filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/subscriptions/);
});

test('a long category starts folded, naming its most urgent item; it opens on tap and stays open after visiting an item', async ({ page }) => {
  const many = Array.from({ length: 12 }, (_, index) => ({ id: `n-${index}`, title: `E2E task ${index + 1}`, deadline: at(index - 20), status: 'pending' }));
  await mockInbox(page, { ...busy, tasks: many });
  await signIn(page);
  await bell(page).click();
  const studies = page.getByTestId('notifications-toggle-studies').filter({ visible: true });
  const rows = page.getByTestId('notifications-section-studies').filter({ visible: true }).getByTestId('notification-taskOverdue');
  await expect(studies).toHaveAttribute('aria-expanded', 'false');
  await expect(studies).toHaveAttribute('aria-label', 'Studies, 12. 12 new. Overdue: E2E task 1');
  await expect(rows).toHaveCount(0);
  // The other categories are on screen without scrolling.
  await expect(page.getByTestId('notifications-toggle-wellbeing')).toBeInViewport();

  await studies.click();
  await expect(rows).toHaveCount(12);
  await rows.first().click();
  await expect(page).toHaveURL(/\/task-detail/);
  await page.goBack();
  await expect(studies).toHaveAttribute('aria-expanded', 'true');
  await studies.click();
  await expect(rows).toHaveCount(0);
});

test('only the check-in invite lights no dot; with nothing at all the inbox says all caught up, and Scheduled shows reminder history', async ({ page }) => {
  await mockInbox(page, { tasks: [], subscriptions: [], expenses: [], moods: [] });
  await signIn(page);
  await expect(bell(page)).toHaveAttribute('aria-label', 'Notifications');
  await expect(dot(page)).toHaveCount(0);
  await bell(page).click();
  await expect(page.getByTestId('notification-checkIn')).toHaveCount(1);
  await page.unrouteAll({ behavior: 'ignoreErrors' });

  await mockInbox(page, { tasks: [], subscriptions: [], expenses: [], moods: [{ id: 'm1' }] });
  await page.reload();
  await expect(page.getByTestId('notifications-empty')).toContainText("You're all caught up");
  await page.getByTestId('notifications-view-scheduled').click();
  await expect(page.getByTestId('notifications-view-scheduled')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('reminders-upcoming')).toBeVisible();
  await page.getByTestId('notifications-view-now').click();
  await expect(page.getByTestId('notifications-empty')).toBeVisible();
});
