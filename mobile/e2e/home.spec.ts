import { expect, test } from '@playwright/test';
import type { Page, Route } from '@playwright/test';

const email = process.env.E2E_TEST_EMAIL!;
const password = process.env.E2E_TEST_PASSWORD!;
const zone = 'Asia/Kuala_Lumpur';
const HOUR = 3_600_000;

const localDate = (date: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
const at = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();
const today = localDate(new Date());

// Fixture rows for the signed-in student's dashboard queries; dates are relative to the test run.
const fixtures: Record<string, unknown[]> = {
  budgets: [{ amount: '500.00' }],
  expenses: [
    { amount: '120.00', category: 'food', expense_date: today },
    { amount: '30.00', category: 'transport', expense_date: today },
  ],
  tasks: [
    { title: 'E2E overdue essay', subject: 'X', deadline: at(-1), status: 'pending', completed_at: null },
    { title: 'E2E Lab report', subject: 'BCS2233', deadline: at(48), status: 'ongoing', completed_at: null },
    { title: 'E2E far project', subject: 'X', deadline: at(240), status: 'pending', completed_at: null },
    { title: 'E2E finished quiz', subject: 'X', deadline: at(-30), status: 'completed', completed_at: at(-24) },
  ],
  mood_entries: [
    { mood_level: 2, stress_level: 4, recorded_at: at(-1) },
    { mood_level: 1, stress_level: 5, recorded_at: at(-48) },
    { mood_level: 2, stress_level: 3, recorded_at: at(-96) },
  ],
};

async function mockDashboardData(page: Page, data: Record<string, unknown[]>) {
  for (const table of Object.keys(data)) {
    await page.route(`**/rest/v1/${table}?*`, async (route: Route) => {
      if (route.request().method() !== 'GET') return route.continue();
      const url = new URL(route.request().url());
      // Only the Home dashboard selections are replaced; other screens' queries pass through.
      const homeSelect = { budgets: 'amount', expenses: 'amount,category,expense_date', tasks: 'title,subject,deadline,status,completed_at', mood_entries: 'mood_level,stress_level,recorded_at' }[table];
      if (url.searchParams.get('select') !== homeSelect) return route.continue();
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data[table]) });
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

const front = (page: Page, key: string) => page.getByTestId(`deck-card-${key}`);
const showCard = (page: Page, name: string) => page.getByRole('button', { name: `Show ${name} card` }).click();

test('dashboard deck shows verified facts and opens each module, with no AI summary card on Home', async ({ page }) => {
  await mockDashboardData(page, fixtures);
  // Poof's chat now explains the student's data, so Home no longer requests or shows a separate AI summary.
  const insightRequests: string[] = [];
  await page.route('**/api/insights/generate', async (route) => { insightRequests.push(route.request().url()); await route.abort(); });
  await signIn(page);

  // Overview (front, 2026-12-08 revamp): budget status, three rings (budget, this week's tasks, check-in days), up next.
  const overview = front(page, 'overview');
  for (const text of ['RM 150.00', 'RM 350.00 left of RM 500.00', 'Up next', 'E2E Lab report']) await expect(overview).toContainText(text);
  await expect(overview.getByTestId('overview-ring-budget')).toHaveAttribute('aria-label', '30% of your monthly budget used');
  await expect(overview.getByTestId('overview-ring-checkins')).toHaveAttribute('aria-label', 'Checked in on 3 of the last 7 days');
  await expect(overview.getByTestId('overview-ring-checkins')).toContainText('3/7');
  // Scores are never shown on Home (owner rule: words only).
  await expect(overview).not.toContainText('/ 5');
  // Cards behind the front one are not exposed as controls.
  await expect(page.getByRole('button', { name: 'Open Finance' })).toHaveCount(0);

  await showCard(page, 'Finance');
  const money = front(page, 'money');
  for (const text of ['RM 150.00', '30%', 'of budget', 'Spent today', 'Per day left']) await expect(money).toContainText(text);
  await expect(money.getByTestId('money-category-food')).toHaveAttribute('aria-label', 'Food: RM 120.00, 80% of this month’s spending');
  await expect(money.getByTestId('money-category-transport')).toHaveAttribute('aria-label', 'Transport: RM 30.00, 20% of this month’s spending');
  await expect(money.getByTestId('money-today')).toContainText('RM 150.00');
  await showCard(page, 'Studies');
  const studies = front(page, 'studies');
  await expect(studies.getByTestId('studies-overdue')).toHaveAttribute('aria-label', 'Overdue: 1');
  await expect(studies.getByTestId('studies-today')).toHaveAttribute('aria-label', 'Due today: 0');
  await expect(studies.getByTestId('studies-next')).toHaveCount(2);
  for (const text of ['Up next', 'E2E Lab report', 'BCS2233', 'E2E far project']) await expect(studies).toContainText(text);
  await showCard(page, 'Wellbeing');
  const wellbeing = front(page, 'wellbeing');
  for (const text of ['Your mood', 'Low', 'You noted a low mood on several days this week.', 'not medical or professional advice']) {
    await expect(wellbeing).toContainText(text);
  }
  await expect(wellbeing).not.toContainText('/ 5');

  await expect(page.getByText('AI summary', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Refresh summary' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Open Wellbeing' }).click();
  await expect(page).toHaveURL(/\/mind/);
  await page.getByRole('tab', { name: 'Home' }).click();
  await showCard(page, 'Finance');
  await page.getByRole('button', { name: 'Open Finance' }).click();
  await expect(page).toHaveURL(/\/wallet/);
  await page.getByRole('tab', { name: 'Home' }).click();
  await showCard(page, 'Studies');
  await page.getByRole('button', { name: 'Open Studies' }).click();
  await expect(page).toHaveURL(/\/planner/);
  await page.getByRole('tab', { name: 'Home' }).click();
  await expect(front(page, 'overview')).toContainText('RM 150.00');
  expect(insightRequests).toHaveLength(0);
});

test('the deck moves by swipe, peeking cards, dots, and the overview button', async ({ page }) => {
  await mockDashboardData(page, fixtures);
  await page.route('**/api/insights/generate', (route) => route.abort());
  await signIn(page);
  const deck = page.getByTestId('card-deck');
  const selected = (name: string) => expect(page.getByRole('button', { name: `Show ${name} card` })).toHaveAttribute('aria-selected', 'true');
  // On the web the deck is a horizontal snap scroller; a horizontal wheel/trackpad scroll is the swipe.
  const swipe = async (pages: number) => {
    const box = (await deck.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(pages * box.width, 0);
    await page.waitForTimeout(700);
  };

  await selected('Overview');
  await swipe(-1); // nothing before the first card
  await selected('Overview');
  await swipe(1);
  await selected('Finance');
  // Only the front card's controls are exposed.
  await expect(page.getByRole('button', { name: 'Open Finance' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open Studies' })).toHaveCount(0);
  await swipe(1);
  await selected('Studies');
  await swipe(-1);
  await selected('Finance');

  await page.getByRole('button', { name: 'Back to overview' }).click();
  await selected('Overview');

  // Tapping the edge of the card peeking behind brings it forward.
  const box = (await page.getByTestId('deck-card-overview').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y - 9);
  await selected('Finance');

  await showCard(page, 'Wellbeing');
  await selected('Wellbeing');
  await swipe(1); // nothing after the last card
  await selected('Wellbeing');
  await expect(page.getByRole('button', { name: 'Back to overview' })).toHaveCount(1);

  // The Overview card names the cards behind it, as the module decks do; tapping it brings Finance forward.
  await page.getByRole('button', { name: 'Back to overview' }).click();
  await selected('Overview');
  const hint = page.getByTestId('home-deck-hint');
  await expect(hint).toHaveAttribute('aria-label', 'Swipe for Finance · Studies · Wellbeing');
  await hint.click();
  await selected('Finance');
});

test('empty data shows explicit empty states, never invented figures', async ({ page }) => {
  await mockDashboardData(page, { ...fixtures, mood_entries: [], tasks: [], expenses: [], budgets: [] });
  await page.route('**/api/insights/generate', (route) => route.abort());
  await signIn(page);

  // Empty data shows explicit empty states, never invented figures.
  const overview = front(page, 'overview');
  for (const text of ['RM 0.00', 'No monthly budget set', 'No budget', '0/7', 'No upcoming deadlines']) await expect(overview).toContainText(text);
  await showCard(page, 'Finance');
  await expect(front(page, 'money')).toContainText('No expenses recorded this month yet.');
  await expect(front(page, 'money').getByTestId('money-donut')).toHaveCount(0);
  await expect(front(page, 'money')).toContainText('Days left');
  await showCard(page, 'Studies');
  await expect(front(page, 'studies')).toContainText('Nothing due this week');
  await expect(front(page, 'studies')).toContainText('No upcoming deadlines');
  await showCard(page, 'Wellbeing');
  await expect(front(page, 'wellbeing')).toContainText('No check-ins in the last 7 days.');
  await expect(front(page, 'wellbeing')).toContainText('No check-in today yet');
  await expect(front(page, 'wellbeing')).not.toContainText('low mood');

});

test('dashboard loads the signed-in student’s real records without errors', async ({ page }) => {
  // Real Supabase data; only the optional AI request is stubbed so no server is needed.
  await page.route('**/api/insights/generate', (route) => route.abort());
  await signIn(page);
  await expect(front(page, 'overview')).toContainText('Spent this month');
  for (const name of ['Overview', 'Finance', 'Studies', 'Wellbeing']) await expect(page.getByRole('button', { name: `Show ${name} card` })).toBeVisible();
  await expect(page.getByText('We could not load your overview.', { exact: false })).toHaveCount(0);
});

test('the greeting follows the local time of day', async ({ page }) => {
  await page.route('**/api/insights/generate', (route) => route.abort());
  const today = localDate(new Date());
  await page.clock.setFixedTime(new Date(`${today}T08:00:00+08:00`));
  await signIn(page);
  await expect(page.getByText(/^Good morning,\s/)).toBeVisible();
  await page.clock.setFixedTime(new Date(`${today}T15:00:00+08:00`));
  await page.getByRole('tab', { name: 'Finance' }).click();
  await page.getByRole('tab', { name: 'Home' }).click();
  await expect(page.getByText(/^Good afternoon,\s/)).toBeVisible();
  await page.clock.setFixedTime(new Date(`${today}T21:00:00+08:00`));
  await page.getByRole('tab', { name: 'Finance' }).click();
  await page.getByRole('tab', { name: 'Home' }).click();
  await expect(page.getByText(/^Good evening,\s/)).toBeVisible();
});

test('the + button opens quick actions, and the avatar opens Profile', async ({ page }) => {
  await page.route('**/api/insights/generate', (route) => route.abort());
  await signIn(page);

  // Profile is no longer a tab; the bar keeps two tabs either side of the centre action.
  await expect(page.getByRole('tab', { name: 'Profile' })).toHaveCount(0);
  const tabs = page.getByRole('tab');
  await expect(tabs).toHaveCount(4);
  await expect(page.getByRole('tab', { name: 'Home' })).toBeVisible();
  // The pill shows the four tabs in order, each with its word, and the + sits to the right of the pill.
  const fab = (await page.getByTestId('quick-fab').boundingBox())!;
  const home = (await page.getByTestId('home-scroll').boundingBox())!;
  expect(home.y + home.height).toBeGreaterThan(fab.y + fab.height);
  const boxes = await Promise.all(['Home', 'Finance', 'Studies', 'Wellbeing'].map(async (name) => (await page.getByRole('tab', { name }).boundingBox())!));
  for (let i = 1; i < boxes.length; i += 1) expect(boxes[i].x).toBeGreaterThan(boxes[i - 1].x);
  expect(fab.x).toBeGreaterThanOrEqual(boxes[3].x + boxes[3].width - 1);
  for (const name of ['Home', 'Finance', 'Studies', 'Wellbeing']) await expect(page.getByRole('tab', { name })).toContainText(name);
  const homeTab = page.getByRole('tab', { name: 'Home' });
  const financeTab = page.getByRole('tab', { name: 'Finance' });
  const tabList = page.getByRole('tablist');
  const selection = tabList.getByTestId('navigation-selection');
  const selectionAt = (tab: typeof homeTab) => expect.poll(async () => {
    const [selectedBox, tabBox] = await Promise.all([selection.boundingBox(), tab.boundingBox()]);
    return selectedBox && tabBox ? Math.abs(selectedBox.x - tabBox.x) : Infinity;
  }).toBeLessThan(1);
  await expect(tabList).toHaveCSS('background-color', 'rgba(242, 247, 255, 0.88)');
  await expect(tabList).toHaveCSS('backdrop-filter', /blur\(16px\)/);
  await expect(tabList).toHaveCSS('height', '62px');
  await expect(homeTab).toHaveAttribute('aria-selected', 'true');
  await selectionAt(homeTab);
  const financeFeedback = financeTab.getByTestId('navigation-feedback');
  await expect(financeFeedback).toHaveCSS('opacity', '0');
  await financeTab.hover();
  await expect(financeFeedback).toHaveCSS('opacity', '0.4');
  await selectionAt(homeTab);
  await page.mouse.move(0, 0);
  await expect(financeFeedback).toHaveCSS('opacity', '0');
  await financeTab.focus();
  await expect(financeTab).toHaveCSS('border-top-color', 'rgb(18, 59, 114)');
  await financeTab.press('Enter');
  await expect(financeTab).toHaveAttribute('aria-selected', 'true');
  await selectionAt(financeTab);
  await homeTab.click();
  await expect(homeTab).toHaveAttribute('aria-selected', 'true');

  const sheet = page.getByTestId('quick-actions-sheet');
  const open = page.getByRole('button', { name: 'Open quick actions' });
  await open.click();
  await expect(page.getByTestId('quick-fab')).toHaveAttribute('aria-label', 'Close quick actions');
  for (const name of ['Add expense', 'Scan receipt', 'Add task', 'Log mood']) await expect(sheet.getByRole('button', { name })).toBeVisible();
  const lastShortcut = sheet.getByRole('button', { name: 'Log mood' });
  await expect.poll(async () => {
    const box = (await lastShortcut.boundingBox())!;
    return box.y + box.height;
  }).toBeLessThan(fab.y);

  // The × on the + closes it again.
  await page.getByTestId('quick-fab').click();
  await expect(open).toBeVisible();

  const go = async (action: string, url: RegExp) => {
    await page.getByRole('tab', { name: 'Home' }).click();
    await page.getByRole('button', { name: 'Open quick actions' }).click();
    await sheet.getByRole('button', { name: action }).click();
    await expect(page).toHaveURL(url);
  };
  await go('Add expense', /\/add-expense/);
  await page.getByRole('button', { name: 'Go back' }).first().click();
  await go('Add task', /\/add-task/);
  await page.getByRole('button', { name: 'Go back' }).first().click();
  await go('Scan receipt', /\/scan-receipt/);
  await page.getByRole('button', { name: 'Go back' }).first().click();
  await go('Log mood', /\/mind/);
  await expect(page.getByRole('heading', { name: 'Wellbeing', exact: true })).toBeVisible();

  // Switching tabs while the sheet is open closes it.
  await page.getByRole('button', { name: 'Open quick actions' }).click();
  await page.getByRole('tab', { name: 'Studies' }).click();
  await expect(page.getByRole('button', { name: 'Open quick actions' })).toBeVisible();

  await page.getByRole('tab', { name: 'Home' }).click();
  await page.getByRole('button', { name: 'Open profile' }).click();
  await expect(page.getByRole('button', { name: 'Edit profile' })).toBeVisible();
  await page.getByRole('button', { name: 'Go back' }).click();
  await expect(page.getByText('YOUR OVERVIEW')).toBeVisible();
});

test('students can choose up to four quick-action shortcuts, saved for next time', async ({ page }) => {
  await page.route('**/api/insights/generate', (route) => route.abort());
  await signIn(page);
  const sheet = page.getByTestId('quick-actions-sheet');
  const openSheet = () => page.getByRole('button', { name: 'Open quick actions' }).click();

  await openSheet();
  await sheet.getByRole('button', { name: 'Edit shortcuts', exact: true }).click();
  await expect(sheet.getByText('Choose your shortcuts')).toBeVisible();
  await expect(sheet.getByText('4 of 4 selected')).toBeVisible();
  await expect(sheet.getByRole('checkbox')).toHaveCount(7);

  // A fifth shortcut is refused with an explanation.
  const reminders = sheet.getByRole('checkbox', { name: 'Reminders' });
  await reminders.click();
  await expect(sheet.getByText('You can choose up to 4. Remove one to add another.')).toBeVisible();
  await expect(reminders).toHaveAttribute('aria-checked', 'false');

  // Swap Scan receipt for Reminders.
  await sheet.getByRole('checkbox', { name: 'Scan receipt' }).click();
  await expect(sheet.getByText('3 of 4 selected')).toBeVisible();
  await reminders.click();
  await expect(reminders).toHaveAttribute('aria-checked', 'true');
  await sheet.getByRole('button', { name: 'Done' }).click();
  for (const name of ['Add expense', 'Add task', 'Reminders', 'Log mood']) await expect(sheet.getByRole('button', { name })).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Scan receipt' })).toHaveCount(0);

  await sheet.getByRole('button', { name: 'Reminders' }).click();
  await expect(page).toHaveURL(/\/reminders/);

  // The choice survives reopening the app.
  await page.goto('/');
  await expect(page.getByText('YOUR OVERVIEW')).toBeVisible();
  await openSheet();
  await expect(sheet.getByRole('button', { name: 'Reminders' })).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Scan receipt' })).toHaveCount(0);

  // At least one shortcut stays selected, and Reset restores the defaults.
  await sheet.getByRole('button', { name: 'Edit shortcuts', exact: true }).click();
  for (const name of ['Add expense', 'Add task', 'Reminders']) await sheet.getByRole('checkbox', { name }).click();
  await expect(sheet.getByText('1 of 4 selected')).toBeVisible();
  await sheet.getByRole('checkbox', { name: 'Log mood' }).click();
  await expect(sheet.getByText('Keep at least one shortcut.')).toBeVisible();
  await expect(sheet.getByRole('checkbox', { name: 'Log mood' })).toHaveAttribute('aria-checked', 'true');
  await sheet.getByRole('button', { name: 'Reset to default' }).click();
  await expect(sheet.getByText('4 of 4 selected')).toBeVisible();
  await sheet.getByRole('button', { name: 'Done' }).click();
  for (const name of ['Add expense', 'Scan receipt', 'Add task', 'Log mood']) await expect(sheet.getByRole('button', { name })).toBeVisible();
});

test('module card colours can be changed and are remembered; Overview keeps its gradient', async ({ page }) => {
  await mockDashboardData(page, fixtures);
  await page.route('**/api/insights/generate', (route) => route.abort());
  await signIn(page);
  const surface = (key: string) => front(page, key).getByTestId('card-surface');
  const background = (key: string) => surface(key).evaluate((el) => getComputedStyle(el).backgroundColor);

  // The Overview card has no colour option.
  await expect(page.getByRole('button', { name: /card colour$/ })).toHaveCount(0);

  await showCard(page, 'Finance');
  expect(await background('money')).toBe('rgb(11, 91, 211)'); // Royal blue default
  await page.getByRole('button', { name: 'Change Finance card colour' }).click();
  const picker = page.getByTestId('shade-picker');
  await expect(picker.getByText('Finance card colour')).toBeVisible();
  await expect(picker.getByRole('radio')).toHaveCount(6);
  await expect(picker.getByRole('radio', { name: 'Royal blue' })).toHaveAttribute('aria-checked', 'true');
  await picker.getByRole('radio', { name: 'Ocean' }).click();
  await expect(picker.getByRole('radio', { name: 'Ocean' })).toHaveAttribute('aria-checked', 'true');
  await picker.getByRole('button', { name: 'Done' }).click();
  await expect(picker).toHaveCount(0);
  await expect.poll(() => background('money')).toBe('rgb(10, 76, 125)'); // Ocean
  // Other cards keep their own colours.
  expect(await background('studies')).toBe('rgb(15, 46, 107)'); // Navy default

  // The choice is remembered when the app is opened again.
  await page.goto('/');
  await expect(page.getByText('YOUR OVERVIEW')).toBeVisible();
  await expect.poll(() => background('money')).toBe('rgb(10, 76, 125)');
});

type Box = { x: number; y: number; width: number; height: number };
const overlaps = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const middleY = (box: Box) => box.y + box.height / 2;

test('the Home header: logo at the left, the Poof pill at the centre, then the greeting with the avatar beside it', async ({ page }) => {
  await mockDashboardData(page, fixtures);
  await page.route('**/api/insights/generate', (route) => route.abort());
  await signIn(page);

  // One Poof on Home: the pill (the floating launcher and the "unifyd." word are gone).
  await expect(page.getByTestId('poof-launcher')).toHaveCount(0);
  await expect(page.getByText('unifyd.', { exact: true })).toHaveCount(0);
  const pill = page.getByTestId('poof-pill').filter({ visible: true });
  await expect(pill).toHaveCount(1);
  await expect(pill).toHaveAttribute('aria-label', 'Chat with Poof');
  await expect(pill).toContainText('Poof');
  expect(await pill.locator('img').count()).toBe(1);

  const band = (await page.getByTestId('brand-band').filter({ visible: true }).first().boundingBox())!;
  const logo = (await page.getByTestId('home-logo').filter({ visible: true }).boundingBox())!;
  const pillBox = (await pill.boundingBox())!;
  const greeting = (await page.getByText(/^Good (morning|afternoon|evening),/).boundingBox())!;
  const avatar = (await page.getByRole('button', { name: 'Open profile' }).boundingBox())!;
  // Row 1: the trimmed logo (36 pt tall) lined up with the greeting's left edge, the pill centred in the band, both above the greeting.
  expect(logo.height).toBeGreaterThanOrEqual(35);
  expect(Math.abs(logo.x - greeting.x)).toBeLessThan(2);
  expect(Math.abs(pillBox.x + pillBox.width / 2 - (band.x + band.width / 2))).toBeLessThan(2);
  expect(Math.abs(middleY(pillBox) - middleY(logo))).toBeLessThan(2);
  expect(pillBox.height).toBeGreaterThanOrEqual(44);
  expect(pillBox.y + pillBox.height).toBeLessThanOrEqual(greeting.y);
  expect(logo.x + logo.width).toBeLessThan(pillBox.x);
  // Row 2: the avatar sits in line with the greeting, at the right.
  expect(avatar.y).toBeLessThan(greeting.y + greeting.height);
  expect(avatar.y + avatar.height).toBeGreaterThan(greeting.y);
  expect(avatar.x).toBeGreaterThan(greeting.x + greeting.width - 1);
  expect(overlaps(pillBox, avatar)).toBe(false);
});

test('the Poof pill opens one chat per tap, from the keyboard too, and holds still under Reduce Motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/insights/generate', (route) => route.abort());
  await signIn(page);
  const pill = page.getByTestId('poof-pill').filter({ visible: true });
  const first = await pill.boundingBox();
  await page.waitForTimeout(600);
  expect(await pill.boundingBox()).toEqual(first);

  // A quick second tap does not open a second chat.
  await pill.click();
  await pill.click({ force: true }).catch(() => undefined);
  await expect(page.getByTestId('poof-assistant')).toHaveCount(1);
  await page.getByTestId('poof-close').click();
  await expect(page.getByTestId('poof-assistant')).toHaveCount(0);

  await pill.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('poof-assistant')).toBeVisible();
});

test('Home spent amounts roll into place, and the Money card waits until it is in front', async ({ page }) => {
  await mockDashboardData(page, fixtures);
  await signIn(page);
  // Overview is in front, so it rolls at once and settles into plain text with the final value.
  const overview = page.getByTestId('overview-spent');
  await expect(overview).toHaveAttribute('aria-label', 'Spent this month, RM 150.00');
  await expect(overview.getByTestId('overview-spent-roll')).toHaveCount(0);
  await expect(overview).toContainText('RM 150.00');

  // The Money card waits behind the deck instead of rolling unseen.
  const money = page.getByTestId('money-spent');
  await expect(money).toHaveAttribute('aria-label', 'Spent this month, RM 150.00');
  await page.waitForTimeout(1200);
  expect(await money.getByTestId('money-spent-roll').count(), 'still waiting behind the front card').toBeGreaterThan(0);
  await showCard(page, 'Finance');
  await expect(money.getByTestId('money-spent-roll')).toHaveCount(0);
  await expect(front(page, 'money')).toContainText('RM 150.00');

  // Coming back to the Overview card from another card rolls its amount again from RM 0.00.
  await showCard(page, 'Wellbeing');
  await page.getByRole('button', { name: 'Back to overview' }).click();
  await expect.poll(() => overview.getByTestId('overview-spent-roll').count(), { timeout: 2000, intervals: [20] }).toBeGreaterThan(0);
  await expect(overview.getByTestId('overview-spent-roll')).toHaveCount(0);
  await expect(overview).toContainText('RM 150.00');

  // Returning to Home from another tab, with Overview still in front and the same total, does not replay.
  await page.getByRole('tab', { name: 'Finance' }).click();
  await page.getByRole('tab', { name: 'Home' }).click();
  await expect(page.getByTestId('overview-spent')).toHaveAttribute('aria-label', 'Spent this month, RM 150.00');
  await expect(page.getByTestId('overview-spent').getByTestId('overview-spent-roll')).toHaveCount(0);
});
