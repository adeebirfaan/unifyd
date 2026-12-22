import { expect, test } from '@playwright/test';

const email = process.env.E2E_TEST_EMAIL!;
const password = process.env.E2E_TEST_PASSWORD!;

// Wellbeing Phase 1 (SRS-FR-1101, 1107, 1108): Get help is one tap from Mind, its links open
// the dialler or browser, and nothing about it is sent to the server or AI.
test('Get help opens from Mind with counsellor booking and support lines', async ({ page }) => {
  await page.addInitScript(() => {
    const opened: string[] = [];
    (window as unknown as { __opened: string[] }).__opened = opened;
    window.open = ((url?: string | URL) => { opened.push(String(url)); return null; }) as typeof window.open;
  });
  const sideTraffic: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (url.includes('/api/') || url.includes('/rest/v1/wellbeing')) sideTraffic.push(url);
  });

  await page.goto('/');
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByRole('textbox', { name: 'Password' }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('tab', { name: 'Wellbeing' }).click();
  await expect(page.getByRole('heading', { name: 'Wellbeing', exact: true })).toBeVisible();

  const entry = page.getByTestId('mind-get-help');
  await expect(entry).toContainText('Get help');
  await entry.click();

  await expect(page.getByRole('heading', { name: 'Get help', exact: true })).toBeVisible();
  await expect(page.getByTestId('help-counsellor')).toContainText('UMPSA counsellor');
  // Sections fold like a dropdown: the help lines start open, the counsellor section opens on tap.
  await expect(page.getByTestId('help-now-toggle')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByTestId('help-line-999')).toBeVisible();
  await expect(page.getByTestId('help-counsellor-toggle')).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByTestId('help-book')).toHaveCount(0);
  await page.getByTestId('help-counsellor-toggle').click();
  await expect(page.getByTestId('help-counsellor-toggle')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByTestId('help-counsellor')).toContainText('MyGading › Student Life › e-Sejahtera › Booking');
  await expect(page.getByTestId('help-centre')).toContainText('Pusat Sejahtera');
  await expect(page.getByTestId('help-centre')).toContainText('09-431 6999');
  await expect(page.getByTestId('help-centre')).toContainText('Mon–Fri, 8 am–5 pm');
  await expect(page.getByTestId('help-line-0376272929')).toContainText('Befrienders KL');
  await expect(page.getByTestId('help-line-15555')).toContainText('Talian HEAL');
  await expect(page.getByTestId('help-line-999')).toContainText('999');
  await expect(page.getByText('Unifyd is not an emergency service.')).toBeVisible();
  // Calm wording: no clinical labels on this screen.
  const text = (await page.getByTestId('help-counsellor').locator('..').innerText()).toLowerCase();
  for (const word of ['depression', 'severe', 'symptom', 'disorder', 'score']) expect(text).not.toContain(word);

  await page.getByTestId('help-book').click();
  await page.getByTestId('help-counsellors').click();
  // react-native-web sends tel: links through window.location, which the test browser ignores,
  // so phone rows are checked by their call labels; the numbers come from constants/supportLines.ts.
  await expect(page.getByRole('link', { name: 'Call Pusat Sejahtera: 09-431 6999, Mon–Fri, 8 am–5 pm' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Call Befrienders KL (24 hours): 03-7627 2929' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Call Talian HEAL mental health line: 15555' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Call Emergency services: 999' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __opened: string[] }).__opened)).toEqual([
    'https://gading.ump.edu.my/ump/r/student/sppa-portal/login-page',
    'https://sites.google.com/umpsa.edu.my/pusatsejahteraumpsa/about-us/counsellor-by-faculty',
  ]);

  await page.getByRole('button', { name: 'Go back' }).last().click();
  await expect(page.getByTestId('mind-get-help')).toBeVisible();
  expect(sideTraffic).toEqual([]);
});

async function signInToMind(page: import('@playwright/test').Page) {
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByRole('textbox', { name: 'Password' }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('tab', { name: 'Wellbeing' }).click();
  await expect(page.getByRole('heading', { name: 'Wellbeing', exact: true })).toBeVisible();
}

// Wellbeing Phase 2 (SRS-FR-1102), revised 2026-12-07: patterns with pauses, 1/3/5 minutes, a 3 s "Get ready", a
// count that goes up, stop any time, nothing sent. The choice is kept on the device only.
const clearBreathingPrefs = (page: import('@playwright/test').Page) => page.evaluate(() => {
  for (const key of Object.keys(localStorage)) if (key.startsWith('unifyd:breathing:')) localStorage.removeItem(key);
});

test('Breathing break offers patterns and lengths, guides with pauses, stops, and finishes', async ({ page }) => {
  const sideTraffic: string[] = [];
  page.on('request', (request) => { if (request.url().includes('/api/')) sideTraffic.push(request.url()); });
  await signInToMind(page);
  await clearBreathingPrefs(page);

  const entry = page.getByTestId('mind-breathing');
  await expect(entry).toContainText('Breathe');
  await entry.click();
  await expect(page.getByRole('heading', { name: 'Breathing break' })).toBeVisible();
  await expect(page.getByText('Pick a pattern. Stop any time.')).toBeVisible();
  await expect(page.getByText('A short pause, not a treatment.')).toBeVisible();

  // Calm and 1 minute by default; a choice shows its steps and is remembered on this device.
  await expect(page.getByTestId('breathing-pattern-calm')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('breathing-length-1')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('breathing-steps')).toHaveText('In 4 · Hold 2 · Out 6 · Rest 2');
  await page.getByTestId('breathing-pattern-deep').click();
  await expect(page.getByTestId('breathing-steps')).toHaveText('In 4 · Hold 7 · Out 8');
  await page.getByTestId('breathing-length-5').click();
  await expect.poll(() => page.evaluate(() => Object.entries(localStorage).find(([key]) => key.startsWith('unifyd:breathing:'))?.[1] ?? null))
    .toBe(JSON.stringify({ pattern: 'deep', length: 5, haptics: true }));
  await page.getByTestId('breathing-vibration').click();
  await expect(page.getByTestId('breathing-vibration')).toHaveAttribute('aria-checked', 'false');
  await page.getByTestId('breathing-pattern-calm').click();
  await page.getByTestId('breathing-length-1').click();

  // Real time: Get ready, then breathe in counting up, then hold, and Stop returns to the choices.
  await page.getByTestId('breathing-start').click();
  await expect(page.getByTestId('breathing-phase')).toHaveText('Get ready');
  await expect(page.getByText('Sit comfortably. Relax your shoulders.')).toBeVisible();
  await expect(page.getByTestId('breathing-phase')).toHaveText('Breathe in', { timeout: 5000 });
  await expect(page.getByTestId('breathing-count')).toHaveText('1');
  await expect(page.getByTestId('breathing-left')).toContainText('left');
  await expect(page.getByTestId('breathing-phase')).toHaveText('Hold', { timeout: 6000 });
  await page.getByTestId('breathing-stop').click();
  await expect(page.getByTestId('breathing-start')).toHaveText('Start');
  await expect(page.getByTestId('breathing-pattern')).toBeVisible();

  // Jump to each elapsed-time checkpoint without replaying every animation frame.
  await page.clock.install();
  await page.getByTestId('breathing-start').click();
  await expect(page.getByTestId('breathing-phase')).toHaveText('Get ready');
  await page.clock.fastForward(4_000);
  await expect(page.getByTestId('breathing-phase')).toHaveText('Breathe in');
  await page.clock.fastForward(12_000); // 16 s: 13 s of breathing = in 4, hold 2, out 6, then rest
  await expect(page.getByTestId('breathing-phase')).toHaveText('Rest');
  await page.clock.fastForward(44_000); // past the 3 s lead-in and four 14 s cycles
  await expect(page.getByTestId('breathing-phase')).toHaveText('Done');
  await expect(page.getByText('Notice how you feel.')).toBeVisible();
  await expect(page.getByTestId('breathing-start')).toHaveText('Again');
  await page.getByTestId('breathing-close').click();
  await expect(page.getByRole('heading', { name: 'Wellbeing', exact: true })).toBeVisible();
  expect(sideTraffic).toEqual([]);
  await clearBreathingPrefs(page);
});

test('Breathing break keeps the circle still under Reduce Motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await signInToMind(page);
  await page.getByTestId('mind-breathing').click();
  await page.getByTestId('breathing-start').click();
  await expect(page.getByTestId('breathing-phase')).toHaveText('Breathe in', { timeout: 5000 });
  const circle = page.getByTestId('breathing-circle');
  const first = await circle.evaluate((element) => getComputedStyle(element).transform);
  await page.waitForTimeout(1500);
  expect(await circle.evaluate((element) => getComputedStyle(element).transform)).toBe(first);
  await page.getByTestId('breathing-stop').click();
});

// Wellbeing Phase 3 (SRS-FR-1103): after a save, the check-in card shows "Checked in", breathing and two tips, until
// Check in again (Wellbeing polish 2026-12-07).
// The insert is mocked so no real check-in rows are written.
test('After a check-in, the card offers breathing and two tips until Check in again', async ({ page }) => {
  await page.route('**/rest/v1/mood_entries*', async (route) => {
    if (route.request().method() === 'POST') await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id: '00000000-0000-4000-8000-00000000e2e3' }) });
    else await route.continue();
  });
  await signInToMind(page);
  await expect(page.getByTestId('mind-after-checkin')).toHaveCount(0);

  // Folded until tapped (2026-12-22).
  await expect(page.getByTestId('mind-checkin-toggle')).toHaveAttribute('aria-expanded', 'false');
  await page.getByTestId('mind-checkin-toggle').click();

  // Low mood, high stress: breathing plus a trusted person and rest.
  await page.getByRole('radio', { name: 'Mood: Low', exact: true }).click();
  await page.getByRole('radio', { name: 'Stress: Heavy', exact: true }).click();
  await page.getByRole('button', { name: 'Save check-in' }).click();
  await expect(page.getByTestId('mind-toast')).toContainText('Check-in saved.');
  const card = page.getByTestId('mind-after-checkin');
  await expect(page.getByTestId('mind-checkin').getByTestId('mind-after-checkin')).toBeVisible();
  await expect(card).toContainText('Take a breath?');
  await expect(card).toContainText('Talk to someone you trust.');
  await expect(card).toContainText('Make time to rest and sleep.');
  await card.getByTestId('mind-checkin-again').click();
  await expect(card).toHaveCount(0);

  // A calm check-in: everyday tips, no breathing invitation.
  await page.getByRole('radio', { name: 'Mood: Very good', exact: true }).click();
  await page.getByRole('radio', { name: 'Stress: Very light', exact: true }).click();
  await page.getByRole('button', { name: 'Save check-in' }).click();
  await expect(card).toContainText('Drink water and eat a proper meal.');
  await expect(card.getByTestId('mind-after-breathe')).toHaveCount(0);

  // Start opens the breathing break; coming back, the "Checked in" card is still there.
  await card.getByTestId('mind-checkin-again').click();
  await page.getByRole('radio', { name: 'Mood: Neutral', exact: true }).click();
  await page.getByRole('radio', { name: 'Stress: Moderate', exact: true }).click();
  await page.getByRole('button', { name: 'Save check-in' }).click();
  await card.getByTestId('mind-after-breathe').click();
  await expect(page.getByRole('heading', { name: 'Breathing break' })).toBeVisible();
  await page.getByRole('button', { name: 'Go back' }).last().click();
  await expect(page.getByTestId('mind-checked-in')).toContainText('Checked in at');

  // Folding the card keeps the result on its heading row.
  await page.getByTestId('mind-checkin-toggle').click();
  await expect(page.getByTestId('mind-checked-in')).toHaveCount(0);
  await expect(page.getByTestId('mind-checkin-toggle')).toContainText('Checked in at');
});

// Wellbeing Phase 4 (SRS-FR-1104): a Home invite at most once per local day, only with no check-in today.
test('Home invites a daily check-in once per day and never after a check-in', async ({ page }) => {
  let checkedInToday = false;
  await page.route('**/rest/v1/mood_entries*', async (route) => {
    const url = new URL(route.request().url());
    const select = url.searchParams.get('select');
    if (route.request().method() === 'GET' && select === 'id') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(checkedInToday ? [{ id: '00000000-0000-4000-8000-00000000e2e4' }] : []) });
    } else if (route.request().method() === 'GET' && select === 'mood_level,stress_level,recorded_at') {
      await route.fulfill({ json: [] });
    } else await route.continue();
  });
  const clearInvite = () => page.evaluate(() => { for (const key of Object.keys(localStorage)) if (key.startsWith('unifyd:checkin-invite:')) localStorage.removeItem(key); });
  const invite = page.getByTestId('home-checkin-invite');

  await page.goto('/');
  await clearInvite();
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByRole('textbox', { name: 'Password' }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(invite).toContainText('How are you today?');
  const stored = await page.evaluate(() => Object.entries(localStorage).find(([key]) => key.startsWith('unifyd:checkin-invite:'))?.[1]);
  const today = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
  expect(stored).toBe(today);

  // Not now hides it, and it does not come back today: not on returning to Home, not after a reload.
  await page.getByTestId('home-checkin-invite-dismiss').click();
  await expect(invite).toHaveCount(0);
  await page.getByRole('tab', { name: 'Wellbeing' }).click();
  await expect(page).toHaveURL(/\/mind$/);
  await page.getByRole('tab', { name: 'Home' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText('YOUR OVERVIEW')).toBeVisible();
  await expect(invite).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('YOUR OVERVIEW')).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(invite).toHaveCount(0);

  // A new day's invite: Check in opens Mind.
  await clearInvite();
  await page.reload();
  await page.getByTestId('home-checkin-invite-open').click();
  // The link means "check in", so the folded card is already open.
  await expect(page.getByTestId('mind-checkin-toggle')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('heading', { name: 'Wellbeing', exact: true })).toBeVisible();

  // With a check-in today there is no invite, even when none was shown yet.
  checkedInToday = true;
  await clearInvite();
  await page.goto('/');
  await expect(page.getByText('YOUR OVERVIEW')).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(invite).toHaveCount(0);
});

// Wellbeing Phase 5 (SRS-FR-1105, 1108): five plain feelings, one result line, no score, nothing saved or sent.
test('How have you been: calm and help outcomes, with nothing saved or sent', async ({ page }) => {
  const writes: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (url.includes('/api/') || (url.includes('/rest/v1/') && request.method() !== 'GET')) writes.push(`${request.method()} ${url}`);
  });
  await signInToMind(page);
  await page.getByTestId('mind-reflect').click();
  await expect(page.getByRole('heading', { name: 'How have you been?' })).toBeVisible();
  await expect(page.getByText('Your answers are not saved.')).toBeVisible();
  await page.getByTestId('reflect-start').click();

  const feelings = ['Hard to relax', 'Feeling low', 'Worried or panicky', 'No energy or interest', 'Hard to sleep'];
  const question = page.getByTestId('reflect-question');
  // Progress is dots; the words are its accessible name (Wellbeing polish).
  await expect(page.getByTestId('reflect-progress')).toHaveAttribute('aria-label', '1 of 5');
  await expect(question).toContainText(feelings[0]);
  await page.getByTestId('reflect-answer-sometimes').click();
  // Back keeps the earlier answer selected.
  await expect(page.getByTestId('reflect-progress')).toHaveAttribute('aria-label', '2 of 5');
  await page.getByTestId('reflect-back').click();
  await expect(question).toContainText(feelings[0]);
  await expect(page.getByTestId('reflect-answer-sometimes')).toHaveAttribute('aria-checked', 'true');
  for (let i = 0; i < 5; i++) {
    await expect(question).toContainText(feelings[i]);
    await page.getByTestId(i % 2 ? 'reflect-answer-notReally' : 'reflect-answer-sometimes').click();
  }
  await expect(page.getByTestId('reflect-result-line')).toHaveText('Everyone feels this sometimes.');
  await expect(page.getByTestId('reflect-get-help')).toBeVisible();
  const resultText = (await page.getByTestId('reflect-result').innerText()).toLowerCase();
  for (const word of ['score', 'severe', 'mild', 'depression', 'anxiety', 'symptom', '/']) expect(resultText).not.toContain(word);
  await page.getByTestId('reflect-done').click();
  await expect(page.getByTestId('mind-reflect')).toBeVisible();

  // Any Often: the counsellor-or-doctor line, and Get help opens the help screen.
  await page.getByTestId('mind-reflect').click();
  await page.getByTestId('reflect-start').click();
  for (let i = 0; i < 5; i++) await page.getByTestId(i === 3 ? 'reflect-answer-often' : 'reflect-answer-notReally').click();
  await expect(page.getByTestId('reflect-result-line')).toHaveText('This has been often. Talking to a counsellor or doctor can help.');
  await page.getByTestId('reflect-get-help').click();
  await expect(page.getByRole('heading', { name: 'Get help', exact: true })).toBeVisible();
  expect(writes).toEqual([]);
});

// Wellbeing Phase 5 (SRS-FR-1106): Home invites the reflection when the low-mood rule is met; Not now lasts the day.
test('Home invites the reflection on repeated low mood, ahead of the daily check-in', async ({ page }) => {
  const at = (daysAgo: number) => { const d = new Date(); d.setDate(d.getDate() - daysAgo); d.setHours(10, 0, 0, 0); return d.toISOString(); };
  await page.route('**/rest/v1/mood_entries*', async (route) => {
    const select = new URL(route.request().url()).searchParams.get('select');
    if (select === 'id') await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    else if (select === 'mood_level,stress_level,recorded_at') await route.fulfill({ status: 200, contentType: 'application/json',
      body: JSON.stringify([0, 1, 2].map((days) => ({ mood_level: 1, stress_level: 3, recorded_at: at(days) }))) });
    else await route.continue();
  });
  const clearKeys = () => page.evaluate(() => { for (const key of Object.keys(localStorage)) if (/^unifyd:(reflection|checkin)-invite:/.test(key)) localStorage.removeItem(key); });
  const reflect = page.getByTestId('home-reflect-invite');

  await page.goto('/');
  await clearKeys();
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByRole('textbox', { name: 'Password' }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(reflect).toContainText('How have you been?');
  await expect(page.getByTestId('home-checkin-invite')).toHaveCount(0);

  // Not now: the reflection invite leaves for today (the daily check-in invite may then show) and stays away after a reload.
  await page.getByTestId('home-reflect-invite-dismiss').click();
  await expect(reflect).toHaveCount(0);
  await expect(page.getByTestId('home-checkin-invite')).toBeVisible();
  await page.reload();
  await expect(page.getByText('YOUR OVERVIEW')).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(reflect).toHaveCount(0);

  // Another day: Start opens the reflection.
  await clearKeys();
  await page.reload();
  await page.getByTestId('home-reflect-invite-open').click();
  await expect(page.getByText('Your answers are not saved.')).toBeVisible();
  await clearKeys();
});
