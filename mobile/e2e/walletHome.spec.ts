import { expect, test } from '@playwright/test';
import type { Page, Route } from '@playwright/test';

const email = process.env.E2E_TEST_EMAIL!;
const password = process.env.E2E_TEST_PASSWORD!;
const SELECTS = {
  history: 'id,title,amount,category,expense_date,notes,created_at',
  period: 'id,amount,category',
  budget: 'id,amount,period_type,period_start',
  subscriptions: 'id,name,next_billing_date,is_active',
  split: 'id,split_bill_participants(share_amount,is_self,is_settled)',
};
const json = (route: Route, body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body) });
const iso = (offset = 0) => { const d = new Date(); d.setDate(d.getDate() + offset); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

type Data = {
  expenses?: { amount: number; category: string; title?: string; daysAgo?: number; note?: string }[];
  budget?: number | null;
  renewals?: { name: string; days: number }[];
  owed?: number;
  failPeriod?: boolean;
};

/** Every Wallet read is mocked from one fictional data set, so totals are known and nothing touches real rows. */
async function mockWallet(page: Page, data: Data) {
  const expenses = (data.expenses ?? []).map((expense, index) => ({
    id: `00000000-0000-4000-9400-${String(index + 1).padStart(12, '0')}`, title: expense.title ?? `Mock ${index + 1}`, amount: expense.amount,
    category: expense.category, expense_date: iso(-(expense.daysAgo ?? 0)), notes: expense.note ?? null, created_at: new Date(Date.now() - index * 1000).toISOString(),
  }));
  await page.route('**/rest/v1/expenses?*', (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const select = new URL(route.request().url()).searchParams.get('select');
    if (select === SELECTS.period) return data.failPeriod ? json(route, { message: 'down' }, 500) : json(route, expenses.map(({ id, amount, category }) => ({ id, amount, category })));
    if (select === SELECTS.history) return json(route, expenses);
    return json(route, []);
  });
  await page.route('**/rest/v1/budgets?*', (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const single = (route.request().headers().accept ?? '').includes('vnd.pgrst.object');
    const row = data.budget ? { id: '00000000-0000-4000-9400-0000000000b1', amount: data.budget, period_type: 'monthly', period_start: iso(0).slice(0, 8) + '01' } : null;
    if (single) return row ? json(route, row) : json(route, { code: 'PGRST116' }, 406);
    return json(route, row ? [row] : []);
  });
  await page.route('**/rest/v1/subscriptions?*', (route) => json(route, (data.renewals ?? []).map((renewal, index) => ({ id: `s${index}`, name: renewal.name, next_billing_date: iso(renewal.days), is_active: true }))));
  // Complete rows, as the database returns them, so the split-bill screens can open from these tests too.
  await page.route('**/rest/v1/split_bills?*', (route) => json(route, data.owed ? [{ id: '00000000-0000-4000-9400-0000000000c1', title: 'Mock dinner', total_amount: 10 + data.owed, bill_date: iso(0), category: null, notes: null,
    split_bill_participants: [
      { id: '00000000-0000-4000-9400-0000000000d1', participant_name: 'You', share_amount: 10, is_self: true, is_settled: true, settled_at: new Date().toISOString() },
      { id: '00000000-0000-4000-9400-0000000000d2', participant_name: 'Amir', share_amount: data.owed, is_self: false, is_settled: false, settled_at: null },
    ] }] : []));
}

async function openWallet(page: Page) {
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByRole('textbox', { name: 'Password' }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('tab', { name: 'Finance' }).click();
  await expect(visible(page, 'budget-summary')).toBeVisible();
}
const visible = (page: Page, id: string) => page.getByTestId(id).filter({ visible: true });
// The Finance deck: dots are named "Finance card N of M: <name>"; the front card's dot is selected.
const deckDots = (page: Page) => page.getByRole('button', { name: /^Finance card \d+ of \d+:/ }).filter({ visible: true });
const frontCard = (page: Page, name: string) => expect(page.getByRole('button', { name: new RegExp(`^Finance card \\d+ of \\d+: ${name}$`) }).filter({ visible: true })).toHaveAttribute('aria-selected', 'true');
const showDeckCard = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^Finance card \\d+ of \\d+: ${name}$`) }).filter({ visible: true }).click();
const top = async (page: Page, id: string) => (await visible(page, id).first().boundingBox())!.y;

const sample: Data = {
  budget: 500,
  expenses: [{ amount: 30, category: 'food', title: 'KFC Gambang' }, { amount: 20, category: 'transport', title: 'Grab to campus' }, { amount: 9, category: 'other' }, { amount: 30, category: 'personal' }],
  renewals: [{ name: 'Spotify', days: 2 }],
  owed: 40,
};

test('sections appear in priority order with real figures, and recent expenses start on the first screen', async ({ page }) => {
  await mockWallet(page, sample);
  await openWallet(page);
  // Overview (2026-12-22): three things only: what is left (largest) with the amount a day, the bar (its % read aloud), and spent (a minus amount) against the Budget button. One word each since 2026-12-23.
  await expect(visible(page, 'budget-remaining')).toHaveText(/^RM 411\.00left/);
  await expect(visible(page, 'budget-remaining').getByLabel('Available this month, RM 411.00')).toBeVisible();
  await expect(visible(page, 'budget-amount')).toHaveText('RM 500.00');
  await expect(visible(page, 'budget-spent')).toHaveText('−RM 89.00');
  await expect(visible(page, 'budget-spent')).toHaveAttribute('aria-label', 'Spent, RM 89.00');
  await expect(visible(page, 'budget-pace')).toHaveAttribute('aria-label', /^17\.8% of the budget used, day \d+ of \d+$/);
  await expect(visible(page, 'budget-pace-fill')).toHaveCSS('background-color', 'rgb(22, 163, 74)');
  await expect(visible(page, 'budget-per-day')).toBeVisible();
  await expect(visible(page, 'budget-remaining')).toContainText('a day');
  for (const label of ['Available', 'Spent', 'Per day left']) await expect(visible(page, 'budget-summary')).not.toContainText(label);
  await expect(visible(page, 'budget-manage')).toContainText('RM 500.00');
  await expect(visible(page, 'budget-used')).toHaveCount(0);
  await expect(visible(page, 'budget-daily-average')).toHaveCount(0);
  await expect(visible(page, 'budget-status')).toHaveCount(0);
  await expect(visible(page, 'budget-summary').getByText(/^Day \d+ of \d+$/)).toHaveCount(0);
  // The period pills sit on the card itself.
  await expect(visible(page, 'budget-summary').getByTestId('wallet-period-range')).toBeVisible();
  await expect(visible(page, 'budget-manage')).toContainText('Budget');

  // Categories (2026-12-06 revamp): every real category as a ranked bar with its amount, never invented.
  await showDeckCard(page, 'Spending by category');
  await expect(visible(page, 'breakdown-spent')).toHaveText('RM 89.00');
  await expect(visible(page, 'breakdown-spent')).toHaveAttribute('aria-label', 'This month by category: RM 89.00 spent');
  await expect(visible(page, 'budget-category-food')).toContainText('RM 30.00');
  await expect(visible(page, 'budget-category-personal')).toContainText('RM 30.00');
  await expect(visible(page, 'budget-category-transport')).toContainText('RM 20.00');
  await expect(visible(page, 'budget-category-other')).toContainText('RM 9.00');
  await expect(visible(page, 'budget-category-food')).toHaveAttribute('aria-label', /^Food RM 30\.00, /);

  // No Needs attention card (2026-12-22): renewals and money owed are badges on the shortcuts instead.
  await expect(page.getByTestId('finance-attention')).toHaveCount(0);

  // Order: the deck (overview, by category) → quick actions → recent expenses.
  await expect(deckDots(page)).toHaveCount(2);
  await expect(deckDots(page).nth(0)).toHaveAccessibleName('Finance card 1 of 2: Overview');
  await expect(deckDots(page).nth(1)).toHaveAccessibleName('Finance card 2 of 2: Spending by category');
  const order = [await top(page, 'finance-deck'), await top(page, 'finance-quick-actions')];
  const recent = (await page.getByText('Recent expenses', { exact: true }).filter({ visible: true }).boundingBox())!.y;
  expect([...order, recent]).toEqual([...order, recent].sort((a, b) => a - b));
  // Recent expenses starts within the first screen of a 390 × 844 phone, above the tab bar.
  const tabBar = (await page.getByRole('tab', { name: 'Finance' }).boundingBox())!;
  expect(recent).toBeLessThan(tabBar.y);
  // Recent (2026-12-22): the three newest, no all-time total on the home (it is in the sheet), and "See all 4 expenses".
  await expect(visible(page, 'wallet-total')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Open details for KFC Gambang/ })).toBeAttached();
  await expect(visible(page, 'recent-expense')).toHaveCount(3);
  await expect(visible(page, 'view-all-expenses')).toContainText('See all 4 expenses');
  await visible(page, 'view-all-expenses').click();
  await expect(page.getByTestId('all-expenses-count')).toHaveText('4 expenses recorded · RM 89.00');
});

test('one row of four shortcuts opens Add expense, Scan receipt, Subscriptions and Split bills; Budget is on the Overview card', async ({ page }) => {
  await mockWallet(page, sample);
  await openWallet(page);
  const actions = visible(page, 'finance-quick-actions');
  const go = async (name: string, url: RegExp) => {
    await actions.getByRole('button', { name, exact: true }).click({ timeout: 10_000 });
    await expect(page, `${name} opens its screen`).toHaveURL(url, { timeout: 10_000 });
    await page.getByRole('button', { name: 'Go back' }).filter({ visible: true }).first().click({ timeout: 10_000 });
    await expect(visible(page, 'budget-summary'), `back to Wallet from ${name}`).toBeVisible({ timeout: 10_000 });
  };
  await go('Add expense', /\/add-expense/);
  await go('Scan receipt', /\/scan-receipt/);
  await go('Split bills', /\/split-bills/);
  await go('Subscriptions', /\/subscriptions/);
  // Four shortcuts only (2026-12-22): Budget and All expenses are no longer in the row, so nothing is offered twice.
  await expect(actions.getByRole('button')).toHaveCount(4);
  await expect(visible(page, 'quick-budget')).toHaveCount(0);
  await expect(visible(page, 'quick-all')).toHaveCount(0);
  const boxes = [];
  for (const tile of ['quick-add', 'quick-scan', 'quick-subscriptions', 'quick-split']) {
    const box = (await visible(page, tile).boundingBox())!;
    expect(box.height, `${tile} touch target`).toBeGreaterThanOrEqual(44);
    expect(box.width, `${tile} touch target`).toBeGreaterThanOrEqual(44);
    boxes.push(box);
  }
  // One row, left to right.
  for (let index = 1; index < boxes.length; index++) {
    expect(Math.abs(boxes[index].y - boxes[0].y)).toBeLessThan(1);
    expect(boxes[index].x).toBeGreaterThan(boxes[index - 1].x);
  }
  // Badges: one renewal this week shows "1"; money owed shows a dot (screen readers hear both as the button's hint).
  await expect(visible(page, 'quick-subscriptions-badge')).toHaveText('1');
  await expect(visible(page, 'quick-split-badge')).toBeVisible();
  await expect(visible(page, 'quick-split-badge')).toHaveText('');
  await expect(visible(page, 'quick-subscriptions')).toHaveAttribute('aria-label', 'Subscriptions');
  // Same look as the other modules' shortcuts: Add filled blue, the other three one shared card circle.
  const iconColour = (id: string) => visible(page, id).locator('div').first().evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(await iconColour('quick-add')).toBe('rgb(0, 122, 251)');
  const plain = await iconColour('quick-scan');
  expect(plain).not.toBe('rgb(0, 122, 251)');
  expect(await iconColour('quick-subscriptions')).toBe(plain);
  expect(await iconColour('quick-split')).toBe(plain);
  // Budget: the Overview card's Budget tile opens Manage budget.
  await expect(visible(page, 'budget-manage')).toHaveAccessibleName('Manage budget, RM 500.00');
  await visible(page, 'budget-manage').click();
  await expect(page).toHaveURL(/\/set-budget/);
});

test('with nothing due and nothing owed, the Subscriptions and Split bills shortcuts show no badge', async ({ page }) => {
  await mockWallet(page, { ...sample, renewals: [], owed: 0 });
  await openWallet(page);
  await expect(visible(page, 'quick-subscriptions')).toBeVisible();
  await expect(visible(page, 'quick-subscriptions-badge')).toHaveCount(0);
  await expect(visible(page, 'quick-split-badge')).toHaveCount(0);
});

test('no budget and no expenses show compact empty states', async ({ page }) => {
  await mockWallet(page, {});
  await openWallet(page);
  await expect(visible(page, 'budget-summary')).toContainText('Spent this month');
  await expect(visible(page, 'budget-spent')).toHaveText('RM 0.00');
  // Without a budget two labelled columns give the daily average and the days left, then a full-width "Set a budget".
  await expect(visible(page, 'budget-set')).toHaveText(/Set a budget/);
  await expect(visible(page, 'budget-summary')).toContainText('Daily avg');
  await expect(visible(page, 'budget-daily-average')).toHaveText('RM 0.00');
  await expect(visible(page, 'budget-summary')).toContainText('Days left');
  await expect(visible(page, 'budget-days-left')).toHaveText(/^\d+$/);
  // No budget: no Budget tile, the card's own "Set a budget" button instead (checked at the end of this test).
  await expect(visible(page, 'budget-manage')).toHaveCount(0);
  await expect(visible(page, 'spending-breakdown')).toContainText('No expenses this month yet.');
  // Two cards, so two dots.
  await expect(deckDots(page)).toHaveCount(2);
  await showDeckCard(page, 'Spending by category');
  await visible(page, 'spending-breakdown').getByRole('button', { name: 'Add an expense' }).click();
  await expect(page).toHaveURL(/\/add-expense/);
  await page.getByRole('button', { name: 'Go back' }).filter({ visible: true }).first().click();
  await expect(visible(page, 'finance-attention')).toHaveCount(0);
  await expect(page.getByText('No expenses yet.').filter({ visible: true })).toBeVisible();
  await expect(visible(page, 'view-all-expenses')).toHaveCount(0);
  // The empty card offers the first step.
  await expect(visible(page, 'wallet-empty-add')).toContainText('Add your first expense');
  // Back on Wallet the deck keeps its place; the overview's dot brings it forward (no separate back control).
  await expect(deckDots(page)).toHaveCount(2);
  await frontCard(page, 'Spending by category');
  await showDeckCard(page, 'Overview');
  await frontCard(page, 'Overview');
  // The swipe hint is always shown while other cards exist, and names them (owner decision 2026-12-06).
  await expect(visible(page, 'finance-deck-hint')).toHaveAccessibleName('Swipe for Categories');
  await visible(page, 'budget-summary').getByRole('button', { name: 'Set a budget' }).click();
  await expect(page).toHaveURL(/\/set-budget/);
});

test('near and over budget are written out on the card, and "Adjust" opens Manage budget', async ({ page }) => {
  await mockWallet(page, { budget: 100, expenses: [{ amount: 85, category: 'food' }] });
  await openWallet(page);
  // Near the limit it is written in words under the amount.
  await expect(visible(page, 'budget-status')).toContainText('Almost used up');
  await expect(visible(page, 'budget-pace-fill')).toHaveCSS('background-color', 'rgb(245, 158, 11)');
  await expect(visible(page, 'budget-remaining')).toContainText('RM 15.00left');
  await expect(visible(page, 'budget-manage')).toContainText('Budget');

  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await mockWallet(page, { budget: 75, expenses: [{ amount: 80, category: 'food' }], owed: 12 });
  await page.reload();
  await expect(visible(page, 'budget-overspent')).toContainText('over budget');
  await expect(visible(page, 'budget-overspent')).toContainText('RM 5.00');
  await expect(visible(page, 'budget-pace')).toHaveAttribute('aria-label', /^106\.7% of the budget used/);
  await expect(visible(page, 'budget-pace-fill')).toHaveCSS('background-color', 'rgb(220, 38, 38)');
  // Nothing per day is left when over, so that figure is left out rather than shown as zero.
  await expect(visible(page, 'budget-per-day')).toHaveCount(0);
  await expect(visible(page, 'budget-manage')).toContainText('Adjust');
  await expect(visible(page, 'budget-manage')).toHaveAccessibleName('Manage budget, RM 75.00');
  await visible(page, 'budget-manage').click();
  await expect(page).toHaveURL(/\/set-budget/);
});

test('a period load failure offers a retry instead of figures', async ({ page }) => {
  await mockWallet(page, { ...sample, failPeriod: true });
  await openWallet(page);
  await expect(visible(page, 'budget-summary')).toContainText('We could not load this period’s budget and spending.');
  await expect(visible(page, 'spending-breakdown')).toHaveCount(0);
  await expect(visible(page, 'budget-summary').getByRole('button', { name: 'Try again' })).toBeVisible();
});

test('category bars are ranked largest first, each sized against the largest', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockWallet(page, sample);
  await openWallet(page);
  await showDeckCard(page, 'Spending by category');
  const rows = await visible(page, 'spending-breakdown').locator('[data-testid^="budget-category-"]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-testid')));
  expect(rows).toHaveLength(4);
  expect(rows.slice(0, 2).sort()).toEqual(['budget-category-food', 'budget-category-personal']);
  expect(rows.slice(2)).toEqual(['budget-category-transport', 'budget-category-other']);
});

test('Light mode keeps cards white and readable, and a 320 px phone shows everything above the tab bar', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await mockWallet(page, sample);
  await openWallet(page);
  const bottomOfContent = await page.evaluate(() => {
    const amounts = [...document.querySelectorAll('[data-testid^="quick-"]')].filter((el) => (el as HTMLElement).offsetParent !== null);
    return Math.max(...amounts.map((el) => el.getBoundingClientRect().right));
  });
  expect(bottomOfContent, 'quick actions fit the width').toBeLessThanOrEqual(320);
  // Even at 320 px, the four shortcuts stay in one row.
  const addTile = (await visible(page, 'quick-add').boundingBox())!;
  expect(Math.abs((await visible(page, 'quick-split').boundingBox())!.y - addTile.y)).toBeLessThan(1);
  // Scroll to the end: the last control, "See all" under the three rows (2026-12-22), must clear the tab bar.
  const lastRow = visible(page, 'view-all-expenses');
  await lastRow.scrollIntoViewIfNeeded();
  const rowBox = (await lastRow.boundingBox())!;
  const tabBar = (await page.getByRole('tab', { name: 'Finance' }).boundingBox())!;
  expect(rowBox.y + rowBox.height).toBeLessThanOrEqual(tabBar.y);

  // Light only since 2026-12-06: white cards on the light grey page, the title white on the blue band.
  const backdrop = (el: Element) => { let node: Element | null = el; while (node && getComputedStyle(node).backgroundColor === 'rgba(0, 0, 0, 0)') node = node.parentElement; return node ? getComputedStyle(node).backgroundColor : ''; };
  const band = visible(page, 'brand-band').filter({ has: page.getByRole('heading', { name: 'Finance', exact: true }) });
  expect(await band.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(0, 122, 251)');
  expect(await band.getByRole('heading', { name: 'Finance', exact: true }).evaluate((el) => getComputedStyle(el).color)).toBe('rgb(255, 255, 255)');
  // The cards behind the overview sit on blue shades: Categories on Navy (2026-12-06).
  expect(await visible(page, 'spending-breakdown').first().evaluate(backdrop)).toBe('rgb(15, 46, 107)');
  const colours = await page.evaluate(() => {
    const shown = (id: string) => [...document.querySelectorAll(`[data-testid="${id}"]`)].find((el) => (el as HTMLElement).offsetParent !== null)!;
    const heroAncestor = (() => { let node: Element | null = shown('budget-summary'); while (node && !getComputedStyle(node).backgroundImage.includes('gradient')) node = node.parentElement; return node; })();
    const amount = [...document.querySelectorAll('[data-testid="budget-summary"] [data-testid="budget-amount"]')].find((el) => (el as HTMLElement).offsetParent !== null)!;
    return { hero: heroAncestor ? getComputedStyle(heroAncestor).backgroundImage : '', heroText: getComputedStyle(amount).color };
  });
  // The overview card reuses the Home overview gradient (#007AFB → #34C1FC) with white figures.
  expect(colours.hero).toContain('rgb(0, 122, 251)');
  expect(colours.hero).toContain('rgb(52, 193, 252)');
  expect(colours.heroText).toBe('rgb(255, 255, 255)');
});

const many: Data = { budget: 500, expenses: Array.from({ length: 8 }, (_, index) => ({ amount: 10 + index, category: index % 2 ? 'transport' : 'food', title: `Recent ${index + 1}` })) };
const scroller = (page: Page) => page.evaluate(() => {
  const anchor = [...document.querySelectorAll('[data-testid="budget-summary"]')].find((el) => (el as HTMLElement).offsetParent !== null);
  let node = anchor?.parentElement ?? null;
  while (node && !(node.scrollHeight > node.clientHeight && /auto|scroll/.test(getComputedStyle(node).overflowY))) node = node.parentElement;
  return node ? node.scrollTop : -1;
});

test('more than three expenses: the home shows three and "See all 8 expenses" opens the full history in a sheet', async ({ page }) => {
  await mockWallet(page, many);
  await openWallet(page);
  const rows = page.getByRole('button', { name: /^Open details for Recent / }).filter({ visible: true });
  await expect(rows).toHaveCount(3);
  // Newest first, exactly as the existing history orders them.
  await expect(rows.first()).toHaveAccessibleName(/^Open details for Recent 1\./);
  await expect(rows.last()).toHaveAccessibleName(/^Open details for Recent 3\./);
  const viewAll = visible(page, 'view-all-expenses');
  await expect(viewAll).toContainText('See all 8 expenses');
  await expect(viewAll).toHaveAccessibleName('See all 8 expenses');

  // Remember where the student was, then open the sheet: same URL, full list, close control.
  await viewAll.scrollIntoViewIfNeeded();
  const before = await scroller(page);
  const url = page.url();
  await viewAll.click();
  const sheet = page.getByTestId('all-expenses-sheet');
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText('All expenses');
  // The all-time total lives here now.
  await expect(sheet.getByTestId('all-expenses-count')).toHaveText('8 expenses recorded · RM 108.00');
  await expect(sheet.getByRole('button', { name: /^Open details for Recent / })).toHaveCount(8);
  // The filter button (2026-12-23, as in All tasks): no choices on the page itself until it is opened.
  await expect(sheet.getByRole('radio')).toHaveCount(0);
  // The sheet keeps one height whatever the list holds (2026-12-23); only the list inside scrolls.
  const fullHeight = (await sheet.boundingBox())!.height;
  expect(fullHeight, 'nearly the full screen').toBeGreaterThan(page.viewportSize()!.height * 0.85);
  await sheet.getByRole('button', { name: 'Filter expenses' }).click();
  const panel = sheet.getByTestId('all-expenses-filter-panel');
  // Only the categories in use, plus "All categories". Closing the panel drops the choice.
  await expect(panel.getByRole('radio')).toHaveCount(3);
  await panel.getByRole('radio', { name: 'Transport' }).click();
  await panel.getByRole('button', { name: 'Close filter' }).click();
  await expect(panel).toHaveCount(0);
  await expect(sheet.getByTestId('all-expenses-count')).toHaveText('8 expenses recorded · RM 108.00');
  await sheet.getByRole('button', { name: 'Filter expenses' }).click();
  await expect(panel.getByRole('radio', { name: 'All categories' })).toHaveAttribute('aria-checked', 'true');
  await panel.getByRole('radio', { name: 'Transport' }).click();
  await panel.getByRole('button', { name: 'Show 4 expenses' }).click();
  await expect(panel).toHaveCount(0);
  await expect(sheet.getByRole('button', { name: 'Filter expenses, Transport' })).toBeVisible();
  await expect(sheet.getByRole('button', { name: /^Open details for Recent / })).toHaveCount(4);
  await expect(sheet.getByTestId('all-expenses-count')).toHaveText('4 expenses recorded · RM 56.00');
  // Search narrows by title, together with the filter; no match says so; clearing brings every row back.
  const search = sheet.getByRole('textbox', { name: 'Search expenses by title or note' });
  await search.fill('recent 3');
  await expect(sheet.getByTestId('all-expenses-empty')).toHaveText('No expenses match “recent 3”.');
  expect((await sheet.boundingBox())!.height, 'same height with an empty list').toBeCloseTo(fullHeight, 0);
  await sheet.getByRole('button', { name: 'Remove filter: Transport' }).click();
  await expect(sheet.getByRole('button', { name: /^Open details for Recent / })).toHaveCount(1);
  await expect(sheet.getByTestId('all-expenses-count')).toHaveText('1 expense recorded · RM 12.00');
  await sheet.getByRole('button', { name: 'Clear search' }).click();
  await expect(search).toHaveValue('');
  await expect(sheet.getByRole('button', { name: /^Open details for Recent / })).toHaveCount(8);
  expect(page.url()).toBe(url);
  await expect(sheet.getByRole('button', { name: 'Close expense history' })).toBeVisible();

  // Closing returns to the same Finance position.
  await sheet.getByRole('button', { name: 'Close expense history' }).click();
  await expect(sheet).toHaveCount(0);
  expect(await scroller(page)).toBe(before);
  await expect(viewAll).toBeVisible();

  // A row in the sheet opens its detail exactly like a preview row, and the sheet closes.
  await viewAll.click();
  await page.getByTestId('all-expenses-sheet').getByRole('button', { name: /^Open details for Recent 8\./ }).click();
  await expect(page).toHaveURL(/\/expense-detail/);
  await expect(page.getByTestId('all-expenses-sheet')).toHaveCount(0);
});

test('the history sheet opens in place under Reduce Motion and clears the bottom on a 320 px phone', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 640 });
  await mockWallet(page, many);
  await openWallet(page);
  await page.waitForTimeout(300);
  await visible(page, 'view-all-expenses').click();
  const sheet = page.getByTestId('all-expenses-sheet');
  await expect(sheet).toBeVisible();
  const first = (await sheet.boundingBox())!.y;
  await page.waitForTimeout(500);
  expect((await sheet.boundingBox())!.y, 'no sliding movement').toBe(first);
  // The last row can be scrolled fully into view above the bottom edge; nothing in the app covers the sheet.
  const last = sheet.getByRole('button', { name: /^Open details for Recent 8\./ });
  await last.scrollIntoViewIfNeeded();
  const box = (await last.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(640);
  const closeBox = (await sheet.getByRole('button', { name: 'Close expense history' }).boundingBox())!;
  expect(closeBox.width).toBeGreaterThanOrEqual(44);
  expect(closeBox.height).toBeGreaterThanOrEqual(44);
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
});

test('the history sheet follows a downward touch drag: a short drag settles back, a long drag closes it', async ({ browser }) => {
  // Real touch input (as on a phone), sent through the DevTools protocol, rather than a mouse.
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Kuala_Lumpur' });
  const page = await context.newPage();
  try {
    await mockWallet(page, many);
    await openWallet(page);
    const cdp = await context.newCDPSession(page);
    const viewAll = visible(page, 'view-all-expenses');
    const sheet = page.getByTestId('all-expenses-sheet');
    const touchDrag = async (from: { x: number; y: number }, distance: number, release = true) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from.x, y: from.y }] });
      for (let step = 1; step <= 12; step++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x, y: from.y + (distance * step) / 12 }] });
        await page.waitForTimeout(20);
      }
      if (release) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    const centre = async (locator: ReturnType<Page['getByTestId']>) => { const box = (await locator.boundingBox())!; return { x: box.x + box.width / 3, y: box.y + Math.min(20, box.height / 2) }; };

    await viewAll.tap();
    await expect(sheet).toBeVisible();
    await page.waitForTimeout(600);
    const restY = (await sheet.boundingBox())!.y;

    // While dragging, the sheet moves with the finger; a slow, short drag settles back.
    await touchDrag(await centre(page.getByTestId('all-expenses-drag')), 60, false);
    expect((await sheet.boundingBox())!.y, 'follows the finger').toBeGreaterThan(restY + 40);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(async () => Math.round((await sheet.boundingBox())!.y), { message: 'settles back', timeout: 5000 }).toBe(Math.round(restY));

    // A long drag on the handle area closes it.
    await touchDrag(await centre(page.getByTestId('all-expenses-drag')), 240);
    await expect(sheet, 'long handle drag closes').toHaveCount(0, { timeout: 5000 });

    // Reopening after a drag-close shows the sheet fully up again, not just the dimmed backdrop.
    await viewAll.tap();
    await expect(sheet).toBeVisible();
    await expect.poll(async () => Math.round((await sheet.boundingBox())!.y), { message: 'reopens fully up', timeout: 3000 }).toBe(Math.round(restY));

    // Dragging down on the list while it is at the top also closes it, without opening the row.
    await touchDrag(await centre(sheet.getByRole('button', { name: /^Open details for Recent 1\./ })), 240);
    await expect(sheet, 'list drag at top closes').toHaveCount(0, { timeout: 5000 });
    await expect(page).not.toHaveURL(/\/expense-detail/);

    // The close button still works, again after a drag-close.
    await viewAll.tap();
    await expect.poll(async () => Math.round((await sheet.boundingBox())!.y), { message: 'reopens fully up after a list drag', timeout: 3000 }).toBe(Math.round(restY));
    await page.getByTestId('all-expenses-close').tap();
    await expect(sheet).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test('the preview shows short dates with no day headers; the full-history sheet groups by day with day totals', async ({ page }) => {
  // One today, one yesterday, then three days ago; newest first, as the history query returns them.
  const days = [0, 1, 3, 3, 3, 3, 3];
  await mockWallet(page, { budget: 500, expenses: days.map((daysAgo, index) => ({ amount: 10 + index, category: 'food', title: `Day ${index + 1}`, daysAgo, note: index === 1 ? 'Lunch with Amir' : undefined })) });
  await openWallet(page);
  const today = iso(0); const yesterday = iso(-1); const older = iso(-3);
  const headers = page.locator('[data-testid^="expense-day-"]:not([data-testid^="expense-day-total-"])').filter({ visible: true });

  // Preview (2026-12-22): three rows, no day headers; each row says only its short date (the icon shows the category).
  const rows = visible(page, 'recent-expense');
  await expect(rows).toHaveCount(3);
  await expect(headers).toHaveCount(0);
  await expect(rows.nth(0)).toContainText('Today');
  await expect(rows.nth(0)).not.toContainText('Food');
  await expect(rows.nth(0)).toContainText('RM 10.00');
  await expect(rows.nth(1)).toContainText('Yesterday');
  await expect(rows.nth(1)).not.toContainText('Lunch with Amir');
  const short = new Intl.DateTimeFormat('en-MY', { day: 'numeric', month: 'short', ...(older.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }), timeZone: 'UTC' }).format(new Date(`${older}T00:00:00Z`));
  await expect(rows.nth(2)).toContainText(short);
  await expect(visible(page, 'view-all-expenses')).toContainText('See all 7 expenses');
  // A4 (2026-12-22): the icon sits in a soft circle of the Food colour (Light #EA580C or the shade #FDBA74), not the old grey square.
  const iconCircle = await rows.nth(0).locator('div').first().evaluate((el) => {
    let node: Element | null = el;
    while (node && getComputedStyle(node).backgroundColor === 'rgba(0, 0, 0, 0)') node = node.firstElementChild;
    return node ? getComputedStyle(node).backgroundColor : '';
  });
  expect(iconCircle).toMatch(/^rgba\((234, 88, 12|253, 186, 116), 0\.1[34]\d*\)$/);

  // Sheet: every day, each once, with its own total.
  await visible(page, 'view-all-expenses').click();
  const sheet = page.getByTestId('all-expenses-sheet');
  const longDate = new Intl.DateTimeFormat('en-MY', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${today}T00:00:00Z`));
  await expect(sheet.getByTestId(`expense-day-${today}`)).toHaveAttribute('aria-label', `Expenses for ${longDate}, total RM 10.00`);
  await expect(sheet.getByRole('button', { name: /^Open details for Day / })).toHaveCount(7);
  for (const [date, total] of [[today, 'RM 10.00'], [yesterday, 'RM 11.00'], [older, 'RM 70.00']] as const) {
    await expect(sheet.getByTestId(`expense-day-${date}`)).toHaveCount(1);
    await expect(sheet.getByTestId(`expense-day-total-${date}`)).toHaveText(total);
  }
  const formatted = new Intl.DateTimeFormat('en-MY', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${older}T00:00:00Z`));
  await expect(sheet.getByTestId(`expense-day-${older}`)).toContainText(formatted);
  // Day headers give the date, so sheet rows say the category, plus the note when there is one.
  const sheetRow = sheet.getByRole('button', { name: /^Open details for Day 1\./ });
  await expect(sheetRow).toContainText('Food');
  await expect(sheetRow).not.toContainText('·');
  await expect(sheet.getByRole('button', { name: /^Open details for Day 2\./ })).toContainText('Food · Lunch with Amir');
  // Rows keep their behaviour.
  await sheet.getByRole('button', { name: /^Open details for Day 7\./ }).click();
  await expect(page).toHaveURL(/\/expense-detail/);
});

test('the Finance deck changes cards in one stable place, with a swipe hint, dots and no back-to-overview step', async ({ page }) => {
  await mockWallet(page, sample);
  await openWallet(page);
  const deck = page.getByTestId('finance-deck').filter({ visible: true });
  const swipe = async (pages: number) => {
    const box = (await deck.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(pages * box.width, 0);
    await page.waitForTimeout(700);
  };
  const card = (key: string) => page.getByTestId(`finance-deck-card-${key}`).filter({ visible: true });
  const actions = async () => (await visible(page, 'finance-quick-actions').boundingBox())!;

  // One dot per real card; the overview's hint names the cards behind, and a tap on it shows the next card.
  await frontCard(page, 'Overview');
  await expect(deckDots(page)).toHaveCount(2);
  await expect(visible(page, 'finance-deck-hint')).toHaveAccessibleName('Swipe for Categories');
  await visible(page, 'finance-deck-hint').click();
  await frontCard(page, 'Spending by category');
  await showDeckCard(page, 'Overview');
  await frontCard(page, 'Overview');
  // The selected dot updates during the scroll. Measure after the overview snaps into place.
  await expect.poll(() => deck.evaluate((node) => Math.abs(node.scrollLeft))).toBeLessThan(1);
  const overviewBox = (await card('overview').boundingBox())!;
  const layoutBefore = await actions();

  await swipe(-1); // nothing before the first card
  await frontCard(page, 'Overview');
  await swipe(1);
  await frontCard(page, 'Spending by category');
  // Only the front card's controls are exposed: the overview's figures are hidden from assistive tech now.
  await expect(page.getByRole('button', { name: /^Open details for KFC Gambang/ })).toBeAttached();
  // The selected card takes the overview's exact place and size; nothing below the deck moves.
  const same = (box: { x: number; y: number; width: number; height: number }) => {
    for (const key of ['x', 'y', 'width', 'height'] as const) expect(Math.abs(box[key] - overviewBox[key])).toBeLessThan(1);
  };
  same((await card('categories').boundingBox())!);
  expect(await actions()).toEqual(layoutBefore);
  await expect(page.getByText('Back to overview', { exact: true })).toHaveCount(0);
  await expect(page.getByTestId('finance-deck-back')).toHaveCount(0);
  await swipe(1); // nothing after the last card
  await frontCard(page, 'Spending by category');
  expect(await actions()).toEqual(layoutBefore);
  // Swiping back returns to the overview directly.
  await swipe(-1);
  await frontCard(page, 'Overview');

  // No cards are stacked above the front card (owner decision 2026-12-06); the dots change cards.
  await showDeckCard(page, 'Spending by category');
  await frontCard(page, 'Spending by category');
  await showDeckCard(page, 'Overview');
  await frontCard(page, 'Overview');

  // Internal controls still act, not the deck: the overview's figures stay, and quick actions are untouched.
  await expect(visible(page, 'finance-quick-actions').getByRole('button', { name: 'Add expense', exact: true })).toBeVisible();
});

test('with only two expenses "See all" still opens the full history, so search and the total stay reachable', async ({ page }) => {
  await mockWallet(page, { ...sample, expenses: [{ amount: 12, category: 'food', title: 'Nasi lemak' }, { amount: 8, category: 'transport', title: 'Bus' }] });
  await openWallet(page);
  await expect(visible(page, 'view-all-expenses')).toContainText('See all 2 expenses');
  await visible(page, 'view-all-expenses').click();
  const sheet = page.getByTestId('all-expenses-sheet');
  await expect(sheet.getByRole('button', { name: /^Open details for (Nasi lemak|Bus)\./ })).toHaveCount(2);
  await expect(sheet.getByRole('button', { name: /^Open details for Nasi lemak\./ })).toBeVisible();
});

test('a single available card is shown plainly, with no deck dots, guide, or back control', async ({ page }) => {
  // While the period cannot load, only the overview card (with its retry) exists.
  await mockWallet(page, { ...sample, failPeriod: true });
  await openWallet(page);
  await expect(page.getByTestId('finance-deck-single').filter({ visible: true })).toBeVisible();
  await expect(deckDots(page)).toHaveCount(0);
  await expect(page.getByTestId('finance-deck-hint')).toHaveCount(0);
  await expect(page.getByText('Back to overview', { exact: true })).toHaveCount(0);
});

test('the period pills on the card step back to an earlier month, with past wording and no Set budget, and the label returns to now', async ({ page }) => {
  await mockWallet(page, { ...sample, budget: null });
  // Period reads follow the requested dates here, so each month shows only its own spending.
  const now = new Date();
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 10, 12);
  const isoOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const rows = [{ id: 'p1', amount: 30, category: 'food', expense_date: iso(0) }, { id: 'p2', amount: 12.5, category: 'transport', expense_date: isoOf(lastMonth) }];
  await page.route('**/rest/v1/expenses?*', (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.get('select') !== SELECTS.period) return route.fallback();
    const filters = url.searchParams.getAll('expense_date');
    const from = filters.find((value) => value.startsWith('gte.'))!.slice(4);
    const to = filters.find((value) => value.startsWith('lte.'))!.slice(4);
    return json(route, rows.filter((row) => row.expense_date >= from && row.expense_date <= to).map(({ id, amount, category }) => ({ id, amount, category })));
  });
  await openWallet(page);
  const month = (d: Date) => new Intl.DateTimeFormat('en-MY', { month: 'long', year: 'numeric' }).format(d);
  await expect(visible(page, 'wallet-period-range')).toHaveText(month(now));
  await expect(visible(page, 'wallet-period-next')).toBeDisabled();
  await expect(visible(page, 'budget-spent')).toHaveAttribute('aria-label', 'Spent this month, RM 30.00');

  await visible(page, 'budget-summary').getByRole('button', { name: 'Previous month' }).click();
  await expect(visible(page, 'wallet-period-range')).toHaveText(month(lastMonth));
  await expect(visible(page, 'budget-spent')).toHaveAttribute('aria-label', 'Spent in this period, RM 12.50');
  await expect(visible(page, 'budget-summary')).toContainText('No budget was set for this period.');
  await expect(visible(page, 'budget-summary').getByRole('button', { name: 'Set a budget' })).toHaveCount(0);
  await expect(visible(page, 'budget-days-left')).toHaveCount(0);
  await expect(visible(page, 'wallet-period-next')).toBeEnabled();

  await page.getByRole('button', { name: `${month(lastMonth)}. Back to this month` }).filter({ visible: true }).click();
  await expect(visible(page, 'wallet-period-range')).toHaveText(month(now));
  await expect(visible(page, 'budget-spent')).toHaveAttribute('aria-label', 'Spent this month, RM 30.00');
});
