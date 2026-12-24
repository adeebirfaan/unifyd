import { expect, test } from '@playwright/test';
import type { Route } from '@playwright/test';
import { testClient } from './test-client';

const email = process.env.E2E_TEST_EMAIL!;
const password = process.env.E2E_TEST_PASSWORD!;
const prefix = `E2E Mind ${Date.now()} ${Math.random().toString(36).slice(2, 8)}`;
const createdIds = new Set<string>();

async function cleanup() {
  const { client, userId } = await testClient();
  try {
    const { data: noted, error } = await client.from('mood_entries')
      .select('id,note').eq('user_id', userId).like('note', `${prefix}%`);
    if (error) throw new Error('Could not find Mind test rows for cleanup.');
    for (const row of noted ?? []) if (row.note?.startsWith(prefix)) createdIds.add(row.id);
    for (const id of createdIds) {
      const removed = await client.from('mood_entries').delete().eq('id', id).eq('user_id', userId);
      if (removed.error) throw new Error('Could not clean up a Mind test row.');
    }
    if (createdIds.size) {
      const remaining = await client.from('mood_entries').select('id').eq('user_id', userId).in('id', [...createdIds]);
      if (remaining.error || (remaining.data?.length ?? 0) !== 0) throw new Error('Mind test cleanup left rows behind.');
    }
  } finally { await client.auth.signOut(); }
}

test('private mood check-ins validate, save, order, and delete safely', async ({ page }) => {
  page.on('response', async (response) => {
    if (!response.url().includes('/rest/v1/mood_entries') || response.request().method() !== 'POST' || !response.ok()) return;
    const payload = await response.json().catch(() => null);
    const row = Array.isArray(payload) ? payload[0] : payload;
    if (typeof row?.id === 'string') createdIds.add(row.id);
  });
  let deleteRequests = 0;
  page.on('request', (request) => {
    if (request.url().includes('/rest/v1/mood_entries') && request.method() === 'DELETE') deleteRequests++;
  });

  try {
    await page.goto('/');
    await page.getByRole('textbox', { name: 'Email' }).fill(email);
    await page.getByRole('textbox', { name: 'Password' }).fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('tab', { name: 'Wellbeing' })).toBeVisible();
    await page.getByRole('tab', { name: 'Wellbeing' }).click();
    await expect(page.getByRole('heading', { name: 'Wellbeing', exact: true })).toBeVisible();

    // The check-in is folded until tapped (2026-12-22).
    await expect(page.getByRole('button', { name: 'Save check-in' })).toHaveCount(0);
    await page.getByTestId('mind-checkin-toggle').click();
    // The two end words show which way each row runs until a level is chosen; then the chosen word takes their place.
    const stressChoices = page.getByTestId('mind-stress-choices');
    await expect(stressChoices.getByText('Very light', { exact: true })).toBeVisible();
    await expect(stressChoices.getByText('Very heavy', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Save check-in' }).click();
    await expect(page.getByText('Choose a mood level.')).toBeVisible();
    await expect(page.getByText('Choose a stress level.')).toBeVisible();
    await page.getByRole('radio', { name: 'Mood: Good' }).click();
    await page.getByRole('button', { name: 'Save check-in' }).click();
    await expect(page.getByText('Choose a stress level.')).toBeVisible();
    await page.getByRole('radio', { name: 'Stress: Moderate' }).click();
    await expect(page.getByTestId('mind-stress-choices-chosen')).toContainText('Moderate');
    await expect(stressChoices.getByText('Very light', { exact: true })).toHaveCount(0);
    // The note is tucked behind Add a note (Mind revamp).
    await page.getByTestId('mind-add-note').click();
    await page.getByRole('textbox', { name: 'Private note (optional)' }).fill(`  ${prefix} first  `);

    const failSave = async (route: Route) => {
      if (route.request().method() === 'POST') await route.fulfill({ status: 503, contentType: 'application/json', body: '{}' });
      else await route.continue();
    };
    await page.route('**/rest/v1/mood_entries*', failSave);
    await page.getByRole('button', { name: 'Save check-in' }).click();
    await expect(page.getByText('We could not save your check-in. Please try again.')).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Mood: Good' })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('textbox', { name: 'Private note (optional)' })).toHaveValue(`  ${prefix} first  `);
    await page.unroute('**/rest/v1/mood_entries*', failSave);

    await page.getByRole('button', { name: 'Save check-in' }).click();
    // Wellbeing polish: a toast confirms, and the card shows "Checked in at …" with the follow-up until Check in again.
    await expect(page.getByTestId('mind-toast')).toContainText('Check-in saved.');
    await expect(page.getByTestId('mind-checked-in')).toContainText('Checked in at');
    // Journal owns the page; the former check-in history is now its Check-ins tab.
    await page.getByTestId('mind-journal').click();
    await page.getByTestId('journal-tab-checkins').click();
    await expect(page.getByText(`${prefix} first`)).toBeVisible();
    await expect.poll(() => createdIds.size).toBe(1);
    const firstId = [...createdIds][0];
    const { client, userId } = await testClient();
    try {
      const first = await client.from('mood_entries').select('user_id,mood_level,stress_level,note')
        .eq('id', firstId).eq('user_id', userId).single();
      expect(first.error).toBeNull();
      expect(first.data).toMatchObject({ user_id: userId, mood_level: 4, stress_level: 3, note: `${prefix} first` });
    } finally { await client.auth.signOut(); }

    await page.getByRole('button', { name: 'Go back' }).last().click();
    await page.getByTestId('mind-checkin-again').click();
    await expect(page.getByTestId('mind-add-note')).toBeVisible();
    await page.getByRole('radio', { name: 'Mood: Very good' }).click();
    await page.getByRole('radio', { name: 'Stress: Light' }).click();
    await page.getByRole('button', { name: 'Save check-in' }).click();
    await expect.poll(() => createdIds.size).toBe(2);
    await page.getByTestId('mind-journal').click();
    await page.getByTestId('journal-tab-checkins').click();
    const secondId = [...createdIds][1];
    const secondRow = page.locator(`[data-testid="mind-entry-${secondId}"]`);
    await expect(secondRow).toBeVisible();
    await expect(page.locator('[data-testid^="mind-entry-"]').first()).toHaveAttribute('data-testid', `mind-entry-${secondId}`);
    await expect(secondRow).toHaveAttribute('aria-label', /mood Very good, stress Light\. Edit check-in$/);
    const secondClient = await testClient();
    try {
      const second = await secondClient.client.from('mood_entries').select('mood_level,stress_level,note')
        .eq('id', secondId).eq('user_id', secondClient.userId).single();
      expect(second.error).toBeNull();
      expect(second.data).toMatchObject({ mood_level: 5, stress_level: 2, note: null });
    } finally { await secondClient.client.auth.signOut(); }

    // Delete lives in the edit sheet (tap the row) and is confirmed inside it.
    const sheet = page.getByTestId('mind-edit-sheet');
    await secondRow.click();
    await sheet.getByTestId('mind-edit-delete').click();
    await expect(sheet.getByTestId('mind-delete-confirm')).toContainText('Delete this check-in?');
    await sheet.getByRole('button', { name: 'Cancel' }).click();
    await expect(sheet.getByTestId('mind-delete-confirm')).toHaveCount(0);
    expect(deleteRequests).toBe(0);
    await expect(secondRow).toBeVisible();

    const failDelete = async (route: Route) => {
      if (route.request().method() === 'DELETE') await route.fulfill({ status: 503, contentType: 'application/json', body: '{}' });
      else await route.continue();
    };
    await page.route('**/rest/v1/mood_entries*', failDelete);
    await sheet.getByTestId('mind-edit-delete').click();
    await sheet.getByTestId('mind-delete-yes').click();
    await expect(sheet.getByText('We could not delete this check-in. Please try again.')).toBeVisible();
    await expect(secondRow).toBeVisible();
    await page.unroute('**/rest/v1/mood_entries*', failDelete);
    await sheet.getByTestId('mind-delete-yes').click();
    await expect(secondRow).toHaveCount(0);
    await expect(page.getByTestId('mind-history-toast')).toContainText('Check-in deleted.');
  } finally { await cleanup(); }
});

test('recent trends show only dated owned check-ins and keep notes out of summaries', async ({ page }) => {
  const account = await testClient();
  const userId = account.userId;
  await account.client.auth.signOut();
  const stamps = await page.evaluate(() => {
    const today = new Date();
    const at = (daysAgo: number, minute: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - daysAgo, 0, minute).toISOString();
    return { currentOlder: at(0, 5), currentLatest: at(0, 10), currentPast: at(2, 5), priorOne: at(8, 5), priorTwo: at(9, 5), thirtyPriorOne: at(35, 5), thirtyPriorTwo: at(36, 5) };
  });
  const privateNote = `${prefix} private trend note`;
  const rows = [
    { id: '00000000-0000-4000-8000-000000000101', mood_level: 4, stress_level: 3, recorded_at: stamps.currentOlder, note: null },
    { id: '00000000-0000-4000-8000-000000000102', mood_level: 2, stress_level: 5, recorded_at: stamps.currentLatest, note: privateNote },
    { id: '00000000-0000-4000-8000-000000000103', mood_level: 5, stress_level: 1, recorded_at: stamps.currentPast, note: null },
    { id: '00000000-0000-4000-8000-000000000104', mood_level: 2, stress_level: 4, recorded_at: stamps.priorOne, note: null },
    { id: '00000000-0000-4000-8000-000000000105', mood_level: 3, stress_level: 3, recorded_at: stamps.priorTwo, note: null },
    { id: '00000000-0000-4000-8000-000000000106', mood_level: 1, stress_level: 4, recorded_at: stamps.thirtyPriorOne, note: null },
    { id: '00000000-0000-4000-8000-000000000107', mood_level: 2, stress_level: 4, recorded_at: stamps.thirtyPriorTwo, note: null },
  ];
  let stage: 'empty' | 'single' | 'populated' = 'empty';
  const trendQueries: URL[] = [];
  await page.route('**/rest/v1/mood_entries*', async (route) => {
    if (route.request().method() !== 'GET') { await route.continue(); return; }
    const url = new URL(route.request().url());
    const select = url.searchParams.get('select');
    const trendQuery = select === 'mood_level,stress_level,recorded_at';
    if (trendQuery) trendQueries.push(url);
    const available = stage === 'empty' ? [] : stage === 'single' ? [rows[1]] : rows;
    const dateFilters = url.searchParams.getAll('recorded_at');
    const lower = dateFilters.find((value) => value.startsWith('gte.'))?.slice(4);
    const upper = dateFilters.find((value) => value.startsWith('lt.'))?.slice(3);
    const response = trendQuery
      ? available.filter((row) => (!lower || row.recorded_at >= lower) && (!upper || row.recorded_at < upper))
        .map(({ mood_level, stress_level, recorded_at }) => ({ mood_level, stress_level, recorded_at }))
      : available.slice().sort((a, b) => b.recorded_at.localeCompare(a.recorded_at)).slice(0, 10);
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(response) });
  });

  await page.goto('/');
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByRole('textbox', { name: 'Password' }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('tab', { name: 'Wellbeing' }).click();
  const week = page.getByTestId('mind-week');
  const daily = page.getByTestId('mind-daily');
  const ideas = page.getByTestId('mind-for-you-card');
  await expect(week).toContainText('No check-ins this week.');
  await expect(page.getByTestId('mind-week-comparison')).toHaveCount(0);
  await expect(ideas).toContainText('IDEAS');

  stage = 'single';
  await page.getByRole('tab', { name: 'Finance' }).click();
  await page.getByRole('tab', { name: 'Wellbeing' }).click();
  // The week shows words; the averages are read aloud only (Wellbeing polish).
  await expect(page.getByTestId('mind-week-summary')).toHaveAttribute('aria-label', 'This week: mood Low, average 2.0 out of 5. Stress Very heavy, average 5.0 out of 5. 1 check-in on 1 of 7 days.');
  await expect(page.getByTestId('mind-week-mood')).toHaveText('Low');
  await expect(page.getByTestId('mind-week-poof-2')).toBeVisible();
  await expect(page.getByTestId('mind-week-comparison')).toHaveCount(0);

  stage = 'populated';
  await page.getByRole('tab', { name: 'Finance' }).click();
  await page.getByRole('tab', { name: 'Wellbeing' }).click();
  await expect(page.getByTestId('mind-week-summary')).toHaveAttribute('aria-label', 'This week: mood Good, average 3.7 out of 5. Stress Moderate, average 3.0 out of 5. 3 check-ins on 2 of 7 days.');
  await expect(page.getByTestId('mind-week-mood')).toHaveText('Good');
  const poof = page.getByTestId('mind-week-poof-4');
  await expect(poof).toBeVisible();
  const [poofBox, weekBox] = [(await poof.boundingBox())!, (await week.boundingBox())!];
  expect(Math.round(poofBox.width)).toBe(104);
  expect(Math.round(poofBox.height)).toBe(97);
  expect(poofBox.y).toBeGreaterThanOrEqual(weekBox.y);
  expect(poofBox.x + poofBox.width).toBeLessThanOrEqual(weekBox.x + weekBox.width);
  await expect(page.getByTestId('mind-week-stress').getByText('Stress: Moderate', { exact: true })).toBeVisible();
  await expect(page.getByTestId('mind-daily-legend')).toContainText('Mood');
  await expect(page.getByTestId('mind-daily-legend')).toContainText('Stress (taller = heavier)');
  await expect(page.getByTestId('mind-week-count').getByText('2 of 7 days', { exact: true })).toBeVisible();
  await expect(page.getByTestId('mind-week-comparison')).toHaveText('Mood is higher. Stress is lower.');
  await expect(daily.getByTestId('mind-trend-day-6')).toHaveAttribute('aria-label', /average mood 3\.0 out of 5; average stress 4\.0 out of 5/);
  await expect(daily.getByTestId('mind-trend-day-5')).toHaveAttribute('aria-label', /no check-ins/);
  await expect(ideas).toContainText('Take a short break from your screen.');
  await expect(ideas).toContainText('Consider talking with someone you trust.');
  await expect(page.getByTestId('mind-deck')).not.toContainText(privateNote);

  // The note appears only in the Check-ins list; the 30-day trend is one switch away.
  await page.getByTestId('mind-journal').click();
  await page.getByTestId('journal-tab-checkins').click();
  await expect(page.getByText(privateNote)).toBeVisible();
  await page.getByTestId('mind-view-trends').click();
  await expect(page.getByTestId('mind-chart-legend')).toBeVisible();
  await expect(page.getByTestId('mind-chart-legend')).toContainText('Mood (taller = better)');
  await expect(page.getByTestId('mind-chart-legend')).toContainText('Stress (taller = heavier)');
  const trendCard = page.getByTestId('mind-trend-card');
  await expect(trendCard.getByText('3 check-ins', { exact: true })).toBeVisible();
  await expect(trendCard.getByText(privateNote)).toHaveCount(0);
  await trendCard.getByRole('button', { name: '30 days' }).click();
  await expect(trendCard.getByText('5 check-ins', { exact: true })).toBeVisible();
  await expect(page.getByTestId('mind-trend-lines')).toBeVisible();
  await expect(page.getByTestId('mind-chart-legend')).toContainText('Mood (higher = better)');
  await expect(page.getByTestId('mind-chart-legend')).toContainText('Stress (higher = heavier)');
  expect(trendQueries.length).toBeGreaterThan(0);
  for (const url of trendQueries) {
    expect(url.searchParams.get('user_id')).toBe(`eq.${userId}`);
    expect(url.searchParams.get('select')).not.toContain('note');
    expect(url.searchParams.getAll('recorded_at')).toEqual(expect.arrayContaining([expect.stringMatching(/^gte\./), expect.stringMatching(/^lt\./)]));
  }
});

test('a check-in can be edited without changing its recorded time or owner', async ({ page }) => {
  const seeded = await testClient();
  let entryId = '';
  let original: { recorded_at: string; user_id: string } | null = null;
  try {
    const inserted = await seeded.client.from('mood_entries')
      .insert({ user_id: seeded.userId, mood_level: 2, stress_level: 4, note: `${prefix} edit original` })
      .select('id,recorded_at,user_id').single();
    expect(inserted.error).toBeNull();
    entryId = inserted.data!.id;
    original = { recorded_at: inserted.data!.recorded_at, user_id: inserted.data!.user_id };
    createdIds.add(entryId);
  } finally { await seeded.client.auth.signOut(); }

  const patches: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/rest/v1/mood_entries') && request.method() === 'PATCH') patches.push(request.url());
  });

  try {
    await page.goto('/');
    await page.getByRole('textbox', { name: 'Email' }).fill(email);
    await page.getByRole('textbox', { name: 'Password' }).fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.getByRole('tab', { name: 'Wellbeing' }).click();
    await page.getByTestId('mind-journal').click();
    await page.getByTestId('journal-tab-checkins').click();
    const row = page.locator(`[data-testid="mind-entry-${entryId}"]`);
    await expect(row.getByText(`${prefix} edit original`)).toBeVisible();

    // The sheet opens with the saved values; cancelling sends nothing.
    // Tapping the row opens the edit sheet (Wellbeing polish).
    await row.click();
    const sheet = page.getByTestId('mind-edit-sheet');
    await expect(sheet.getByRole('radio', { name: 'Mood: Low' })).toHaveAttribute('aria-checked', 'true');
    await expect(sheet.getByRole('radio', { name: 'Stress: Heavy' })).toHaveAttribute('aria-checked', 'true');
    await expect(sheet.getByRole('textbox', { name: 'Private note (optional)' })).toHaveValue(`${prefix} edit original`);
    await sheet.getByRole('button', { name: 'Cancel' }).click();
    await expect(sheet).toHaveCount(0);
    expect(patches).toHaveLength(0);

    // A failed save keeps the sheet and the student's changes.
    await row.click();
    await sheet.getByRole('radio', { name: 'Mood: Good' }).click();
    await sheet.getByRole('radio', { name: 'Stress: Light' }).click();
    await sheet.getByRole('textbox', { name: 'Private note (optional)' }).fill(`  ${prefix} edit updated  `);
    const failUpdate = async (route: Route) => {
      if (route.request().method() === 'PATCH') await route.fulfill({ status: 503, contentType: 'application/json', body: '{}' });
      else await route.continue();
    };
    await page.route('**/rest/v1/mood_entries*', failUpdate);
    await sheet.getByRole('button', { name: 'Save changes' }).click();
    await expect(sheet.getByText('We could not update this check-in. Please try again.')).toBeVisible();
    await expect(sheet.getByRole('radio', { name: 'Mood: Good' })).toHaveAttribute('aria-checked', 'true');
    await page.unroute('**/rest/v1/mood_entries*', failUpdate);

    await sheet.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByTestId('mind-history-toast')).toContainText('Check-in updated.');
    await expect(row).toHaveAttribute('aria-label', /mood Good, stress Light\. Edit check-in$/);
    await expect(row.getByText(`${prefix} edit updated`)).toBeVisible();

    const check = await testClient();
    try {
      const saved = await check.client.from('mood_entries').select('user_id,mood_level,stress_level,note,recorded_at')
        .eq('id', entryId).eq('user_id', check.userId).single();
      expect(saved.data).toEqual({ ...original, mood_level: 4, stress_level: 2, note: `${prefix} edit updated` });

      // Clearing the note stores no note rather than an empty string.
      await row.click();
      await sheet.getByRole('textbox', { name: 'Private note (optional)' }).fill('   ');
      await sheet.getByRole('button', { name: 'Save changes' }).click();
      await expect(row.getByText(`${prefix} edit updated`)).toHaveCount(0);
      await expect.poll(async () => (await check.client.from('mood_entries').select('note').eq('id', entryId).single()).data?.note).toBeNull();
    } finally { await check.client.auth.signOut(); }

    for (const url of patches) {
      const params = new URL(url).searchParams;
      expect(params.get('id')).toBe(`eq.${entryId}`);
      expect(params.get('user_id')).toBe(`eq.${original!.user_id}`);
    }
    expect(patches.length).toBeGreaterThanOrEqual(2);
  } finally { await cleanup(); }
});
