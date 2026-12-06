import { expect, test } from '@playwright/test';
import type { Page, Route } from '@playwright/test';
import { testClient } from './test-client';

const email = process.env.E2E_TEST_EMAIL!;
const password = process.env.E2E_TEST_PASSWORD!;
const MINUTE = 60_000;
const CORS = { 'Access-Control-Allow-Origin': '*' };
const json = (route: Route, body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: CORS, body: JSON.stringify(body) });
const id = (n: number) => `00000000-0000-4000-9800-${String(n).padStart(12, '0')}`;
const visible = (page: Page, testID: string) => page.getByTestId(testID).filter({ visible: true });

type Row = Record<string, unknown> & { id: string; user_id: string; reflection?: string | null };
type FakeDb = { online: boolean; rows: Row[]; patches: Record<string, unknown>[] };

/** Fictional tasks and subjects and a fake `focus_sessions` table that also accepts the one-time reflection update. */
async function mock(page: Page, options: { tasks?: Record<string, unknown>[]; state?: (now: number) => unknown; online?: boolean } = {}) {
  const { client, userId } = await testClient();
  await client.auth.signOut();
  const db: FakeDb = { online: options.online ?? true, rows: [], patches: [] };
  await page.route('**/rest/v1/tasks?*', (route) => route.request().method() === 'GET' ? json(route, options.tasks ?? []) : route.fallback());
  await page.route('**/rest/v1/student_semester_courses*', (route) => json(route, [
    { id: id(100), user_id: userId, academic_session: '2026/2027', semester: 1, catalog_course_id: null, course_code: 'BCS3153', course_name: 'Software Evolution', credit_hours: 3, is_custom: true, created_at: '2026-10-01T00:00:00Z' },
  ]));
  await page.route('**/rest/v1/timetable_entries*', (route) => json(route, []));
  await page.route('**/rest/v1/focus_sessions*', (route) => {
    const request = route.request();
    if (!db.online) return route.abort('internetdisconnected');
    const url = new URL(request.url());
    const param = (name: string) => url.searchParams.get(name)?.replace(/^(eq|is)\./, '');
    if (request.method() === 'POST') {
      const row = request.postDataJSON() as Row;
      if (db.rows.some((item) => item.id === row.id)) return json(route, { code: '23505', message: 'duplicate key' }, 409);
      db.rows.push({ ...row, reflection: null });
      return route.fulfill({ status: 201, headers: CORS, body: '' });
    }
    if (request.method() === 'PATCH') {
      // The table's rule: only the owner's completed round, and only while it has no reflection.
      const body = request.postDataJSON() as Record<string, unknown>;
      db.patches.push({ id: param('id'), ...body });
      const row = db.rows.find((item) => item.id === param('id') && item.user_id === param('user_id') && item.reflection === null && item.status === 'completed');
      if (row) row.reflection = body.reflection as string;
      return json(route, row ? [{ id: row.id }] : []);
    }
    const wanted = param('id');
    return json(route, db.rows.filter((item) => item.user_id === param('user_id') && (!wanted || item.id === wanted)));
  });
  const state = options.state ? JSON.stringify(options.state(Date.now())) : '';
  await page.addInitScript(({ userId, state }) => {
    localStorage.setItem(`unifyd:semester-choice:${userId}`, JSON.stringify({ academicSession: '2026/2027', semester: 1 }));
    if (sessionStorage.getItem('companion-e2e-seeded')) return;
    sessionStorage.setItem('companion-e2e-seeded', '1');
    for (const key of ['focus-blocks', 'focus-reflections', 'focus-poof-hidden', 'focus-goal']) localStorage.removeItem(`unifyd:${key}:${userId}`);
    if (state) localStorage.setItem(`unifyd:focus-session:${userId}`, state); else localStorage.removeItem(`unifyd:focus-session:${userId}`);
  }, { userId, state });
  return { userId, db };
}

async function openFocus(page: Page) {
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByRole('textbox', { name: 'Password' }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('tab', { name: 'Studies' }).click();
  await visible(page, 'planner-quick-focus').click();
  await expect(visible(page, 'focus-dial')).toBeVisible();
}

// Poof left the Focus screen on 2026-12-06 (owner decision): this spec now covers only the optional reflection after a round.
const primary = (page: Page) => visible(page, 'focus-primary');
const local = (page: Page, key: string) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), key);

test('no Poof on the Focus screen; after a completed round the reflection can be skipped and the timer carries on', async ({ page }) => {
  const { db } = await mock(page);
  await openFocus(page);
  await expect(visible(page, 'focus-poof')).toHaveCount(0);
  await expect(visible(page, 'focus-poof-message')).toHaveCount(0);
  await page.clock.install();
  await primary(page).click();
  await page.clock.fastForward(25 * MINUTE + 1_000);
  await expect(visible(page, 'focus-phase')).toHaveText('Short break');
  await expect(visible(page, 'focus-reflection')).toContainText('How was your study session?');
  await visible(page, 'focus-reflection-skip').click();
  await expect(visible(page, 'focus-reflection')).toHaveCount(0);
  await expect(visible(page, 'focus-time')).toHaveText(/^4:5\d$/);
  await expect.poll(() => db.rows.length).toBe(1);
  expect(db.patches).toEqual([]);
});

test('a reflection is optional, saved once with its round, and kept on the device while offline', async ({ page }) => {
  const { userId, db } = await mock(page, { online: false });
  await openFocus(page);
  await page.clock.install();
  await visible(page, 'focus-preset-quick').click();
  await primary(page).click();
  await page.clock.fastForward(15 * MINUTE + 1_000);
  await visible(page, 'focus-reflect-tired').click();
  await expect(visible(page, 'focus-reflection')).toContainText('Thanks. Saved privately with this round.');
  await expect(visible(page, 'focus-reflect-great')).toHaveCount(0);
  const waiting = await local(page, `unifyd:focus-blocks:${userId}`);
  expect(waiting).toHaveLength(1);
  expect(await local(page, `unifyd:focus-reflections:${userId}`)).toEqual([{ id: waiting[0].id, reflection: 'tired' }]);

  // Back online: the round is saved first, then its reflection, once.
  db.online = true;
  await page.goBack();
  await visible(page, 'planner-quick-focus').click();
  await expect.poll(() => db.rows[0]?.reflection).toBe('tired');
  await expect.poll(() => local(page, `unifyd:focus-reflections:${userId}`)).toEqual([]);
  expect(db.rows).toHaveLength(1);
  expect(db.patches).toEqual([{ id: waiting[0].id, reflection: 'tired' }]);
});
