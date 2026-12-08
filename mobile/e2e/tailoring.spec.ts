import { expect, test } from '@playwright/test';
import { testClient } from './test-client';

const email = process.env.E2E_TEST_EMAIL!;
const password = process.env.E2E_TEST_PASSWORD!;
const session = '2026/2027';
const prefix = `E2E Tailoring ${Date.now()} ${Math.random().toString(36).slice(2, 7)}`;
const UMPSA = 'Universiti Malaysia Pahang Al-Sultan Abdullah';
const COMPUTING = 'Faculty of Computing';
const MECHANICAL = 'Faculty of Mechanical and Automotive Engineering Technology';
const MALAYA = 'Universiti Malaya';

type Profile = { university: string | null; faculty: string | null; programme: string | null };

async function withProfile(page: import('@playwright/test').Page, values: Profile, action: (client: Awaited<ReturnType<typeof testClient>>['client'], userId: string) => Promise<void>) {
  const { client, userId } = await testClient();
  let original: Profile | null = null;
  try {
    const read = await client.from('profiles').select('university,faculty,programme').eq('id', userId).single();
    if (read.error) throw new Error('Could not read the original tailoring test profile.');
    original = { university: read.data.university, faculty: read.data.faculty, programme: read.data.programme };
    const changed = await client.from('profiles').update(values).eq('id', userId);
    if (changed.error) throw new Error('Could not set the tailoring test profile.');
    await page.addInitScript((id) => localStorage.removeItem(`unifyd:semester-choice:${id}`), userId);
    await page.goto('/');
    await page.getByRole('textbox', { name: 'Email' }).fill(email);
    await page.getByRole('textbox', { name: 'Password' }).fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('tab', { name: 'Home' })).toBeVisible();
    await action(client, userId);
  } finally {
    try {
      const created = await client.from('student_semester_courses').select('id').eq('user_id', userId).like('course_name', `${prefix}%`);
      for (const row of created.data ?? []) await client.from('student_semester_courses').delete().eq('id', row.id).eq('user_id', userId);
    } finally {
      if (original) {
        const restored = await client.from('profiles').update(original).eq('id', userId);
        if (restored.error) throw new Error('Could not restore the original tailoring test profile.');
      }
      await client.auth.signOut();
    }
  }
}

async function openEdit(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: 'Open profile' }).click();
  await page.getByRole('button', { name: 'Edit profile' }).click();
  await expect(page.getByTestId('academic-university')).toBeVisible();
}

async function openSemester(page: import('@playwright/test').Page) {
  await page.getByRole('tab', { name: 'Studies' }).click();
  await page.getByRole('button', { name: 'My semester' }).click();
  await expect(page.getByRole('heading', { name: 'My semester' })).toBeVisible();
}

async function setManualSession(page: import('@playwright/test').Page, termTestId = 'semester-term') {
  await page.getByTestId(termTestId).click();
  const sheet = page.getByTestId(termTestId === 'semester-term' ? 'semester-term-sheet' : 'timetable-term-sheet');
  const input = sheet.getByRole('textbox', { name: 'Academic session' });
  await expect(input).toHaveAttribute('placeholder', '2026/2027');
  await input.fill(session);
  await sheet.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByTestId(termTestId)).toHaveAccessibleName(`Session and semester: ${session} · Semester 1`);
}

async function openHelp(page: import('@playwright/test').Page) {
  await page.getByRole('tab', { name: 'Wellbeing' }).click();
  await page.getByTestId('mind-get-help').click();
  await expect(page.getByRole('heading', { name: 'Get help', exact: true })).toBeVisible();
}

test('UMPSA Computing uses catalogue pickers, semester catalogue, and tailored help; empty university defaults likewise', async ({ page }) => {
  const course = { id: '00000000-0000-4000-8000-000000000071', academic_session: session, semester: 1, faculty_code: 'FK', campus: 'PEKAN', course_code: 'BCS2233', course_name: 'SOFTWARE REQUIREMENT WORKSHOP', credit_hours: null, is_active: true };
  await page.route('**/rest/v1/catalog_courses*', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([course]) }));
  await withProfile(page, { university: UMPSA, faculty: COMPUTING, programme: null }, async (client, userId) => {
    await openEdit(page);
    await expect(page.getByRole('button', { name: /^Faculty or centre:/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Programme:/ })).toBeVisible();
    await expect(page.getByTestId('academic-faculty-text')).toHaveCount(0);
    await expect(page.getByTestId('academic-programme-text')).toHaveCount(0);
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Choose a listed programme.')).toBeVisible();
    const unchanged = await client.from('profiles').select('programme').eq('id', userId).single();
    expect(unchanged.data?.programme).toBeNull();
    await page.getByRole('button', { name: 'Back to profile' }).click();

    await openSemester(page);
    await expect(page.getByTestId('semester-add-custom')).toBeVisible();
    await page.getByTestId('semester-add').click();
    await expect(page.getByText('Choose a catalogue subject')).toBeVisible();
    await expect(page.getByRole('button', { name: /Choose BCS2233 SOFTWARE REQUIREMENT WORKSHOP/ })).toBeVisible();
    await page.getByRole('button', { name: 'Close' }).click();
    await page.getByRole('button', { name: 'Go back' }).click();
    await openHelp(page);
    await expect(page.getByTestId('help-counsellor')).toBeVisible();
    await expect(page.getByTestId('help-counsellor-general')).toHaveCount(0);
    await page.getByRole('button', { name: 'Go back' }).click();

    // The completed-profile database constraint forbids saving a blank university. Mock only this read response to
    // exercise the app's documented legacy/empty fallback without weakening the real profile constraint.
    await page.route('**/rest/v1/profiles?*', async (route) => {
      if (route.request().method() !== 'GET') return route.continue();
      const response = await route.fetch();
      const body = await response.json() as Record<string, unknown> | Record<string, unknown>[];
      const empty = (profile: Record<string, unknown>) => ({ ...profile, university: '', faculty: '', programme: '' });
      return route.fulfill({ response, body: JSON.stringify(Array.isArray(body) ? body.map(empty) : empty(body)) });
    });
    await page.getByRole('tab', { name: 'Home' }).click();
    await page.getByRole('button', { name: 'Open profile' }).click();
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
    await page.getByRole('textbox', { name: 'Email' }).fill(email);
    await page.getByRole('textbox', { name: 'Password' }).fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('tab', { name: 'Home' })).toBeVisible();
    await openSemester(page);
    await expect(page.getByTestId('semester-add-custom')).toBeVisible();
    await page.getByTestId('semester-add').click();
    await expect(page.getByText('Choose a catalogue subject')).toBeVisible();
  });
});

test('UMPSA Mechanical types and saves programme, has custom semester entry, and keeps tailored help', async ({ page }) => {
  await withProfile(page, { university: UMPSA, faculty: MECHANICAL, programme: null }, async (client, userId) => {
    await openEdit(page);
    await expect(page.getByRole('button', { name: /^Faculty or centre:/ })).toBeVisible();
    await expect(page.getByTestId('academic-programme-text')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Programme:/ })).toHaveCount(0);

    // Switching away clears both academic fields. "Other university" also requires a typed name.
    await page.getByTestId('academic-university').click();
    await page.getByTestId('academic-university-search').fill('Malaya');
    await page.getByRole('radio', { name: 'Universiti Malaya (UM)' }).click();
    await expect(page.getByTestId('academic-faculty-text')).toHaveValue('');
    await expect(page.getByTestId('academic-programme-text')).toHaveValue('');
    await page.getByTestId('academic-university').click();
    await page.getByTestId('academic-university-search').fill('Other university');
    await page.getByRole('radio', { name: 'Other university' }).click();
    await expect(page.getByTestId('academic-university-name')).toBeVisible();
    await expect(page.getByTestId('academic-university-name')).toHaveValue('');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Choose or type your university.')).toBeVisible();
    await page.getByTestId('academic-university-name').fill(UMPSA);
    await expect(page.getByTestId('academic-university-name')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Faculty or centre:/ })).toBeVisible();
    await expect(page.getByTestId('academic-faculty-text')).toHaveCount(0);

    await page.getByTestId('academic-university').click();
    await page.getByTestId('academic-university-search').fill('UMPSA');
    await page.getByRole('radio', { name: /UMPSA/ }).click();
    await page.getByRole('button', { name: /^Faculty or centre:/ }).click();
    await page.getByRole('radio', { name: MECHANICAL }).click();
    await page.getByTestId('academic-programme-text').fill(`${prefix} Mechanical programme`);
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByRole('button', { name: 'Edit profile' })).toBeVisible();
    const saved = await client.from('profiles').select('university,faculty,programme').eq('id', userId).single();
    expect(saved.data).toEqual({ university: UMPSA, faculty: MECHANICAL, programme: `${prefix} Mechanical programme` });

    await openSemester(page);
    await expect(page.getByTestId('semester-add-custom')).toHaveCount(0);
    await expect(page.getByText('Your own plan. The subject list covers UMPSA Faculty of Computing only, so add your subjects here yourself.')).toBeVisible();
    await setManualSession(page);
    await page.getByTestId('semester-add').click();
    await expect(page.getByRole('textbox', { name: 'Subject name' })).toBeVisible();
    await page.getByRole('button', { name: 'Close' }).click();
    await page.getByRole('button', { name: 'Go back' }).click();
    await openHelp(page);
    await expect(page.getByTestId('help-counsellor')).toBeVisible();
    await expect(page.getByTestId('help-counsellor-general')).toHaveCount(0);
  });
});

test('Universiti Malaya uses typed fields and own subjects, and links a custom subject in Timetable', async ({ page }) => {
  let subjectName = '';
  await withProfile(page, { university: MALAYA, faculty: null, programme: `${prefix} prior programme` }, async (client, userId) => {
    // Remove only orphaned custom-subject fixtures from an interrupted earlier run of this same spec.
    const orphaned = await client.from('student_semester_courses').select('id').eq('user_id', userId).like('course_name', 'E2E Tailoring % Custom subject');
    for (const row of orphaned.data ?? []) await client.from('student_semester_courses').delete().eq('id', row.id).eq('user_id', userId);
    await openEdit(page);
    await expect(page.getByTestId('academic-faculty-text')).toBeVisible();
    await expect(page.getByTestId('academic-programme-text')).toBeVisible();
    await page.getByTestId('academic-programme-text').fill('');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Type your faculty or centre.')).toBeVisible();
    await page.getByTestId('academic-faculty-text').fill('Faculty of Science');
    await page.getByTestId('academic-programme-text').fill('Physics');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByRole('button', { name: 'Edit profile' })).toBeVisible();

    await openSemester(page);
    await expect(page.getByTestId('semester-add-custom')).toHaveCount(0);
    await expect(page.getByText('Your own plan. The subject list covers UMPSA Faculty of Computing only, so add your subjects here yourself.')).toBeVisible();
    await setManualSession(page);
    subjectName = `${prefix} Custom subject`;
    await page.getByTestId('semester-add').click();
    await page.getByRole('textbox', { name: 'Subject name' }).fill(subjectName);
    await page.getByRole('textbox', { name: 'Course code (optional)' }).fill('TAIL100');
    await page.getByRole('button', { name: 'Save subject' }).click();
    await expect(page.getByText('Subject added.')).toBeVisible();

    await page.getByRole('button', { name: 'Go back' }).click();
    await openHelp(page);
    await expect(page.getByTestId('help-counsellor-general')).toBeVisible();
    await expect(page.getByTestId('help-counsellor')).toHaveCount(0);
    await page.getByRole('button', { name: 'Go back' }).click();
    await page.getByRole('tab', { name: 'Studies' }).click();
    await page.getByRole('button', { name: 'My timetable' }).click();
    await page.getByTestId('timetable-add').click();
    await expect(page.getByText(`Saving to ${session}, Semester 1.`)).toBeVisible();
    const linked = page.getByRole('button', { name: /^Linked subject \(optional\):/ });
    await expect(linked).toBeVisible();
    await linked.click();
    const linkedOption = page.getByRole('radio', { name: subjectName });
    await expect(linkedOption).toBeVisible();
    await linkedOption.click();
    await page.getByRole('button', { name: 'Cancel' }).click();

    // Remove the created subject through My semester, and verify it is gone.
    await page.getByRole('button', { name: 'Go back' }).click();
    await page.getByRole('button', { name: 'My semester' }).click();
    await page.getByRole('button', { name: `Edit ${subjectName}` }).click();
    await page.getByTestId('semester-delete').click();
    await page.getByRole('button', { name: 'Delete subject', exact: true }).last().click();
    await expect(page.getByText('Subject deleted.')).toBeVisible();
    const remains = await client.from('student_semester_courses').select('id').eq('user_id', userId).eq('course_name', subjectName);
    expect(remains.data).toEqual([]);
  });
});
