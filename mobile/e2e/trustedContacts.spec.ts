import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const email = process.env.E2E_TEST_EMAIL!;
const password = process.env.E2E_TEST_PASSWORD!;

// My people (Wellbeing, 2026-12-22): up to three trusted contacts, saved on this phone only (AsyncStorage =
// localStorage on web). Call and Message only open the phone's dialler or SMS app, so they are checked by their labels.

async function signInToWellbeing(page: Page, sent: string[]) {
  page.on('request', (request) => {
    const body = request.postData() ?? '';
    const url = request.url();
    // Only data requests count (Supabase or the app's API); the screen's own code bundle has "trusted" in its name.
    const dataRequest = url.includes('/rest/v1/') || url.includes('/api/') || url.includes('/functions/v1/');
    if (/012-?345|Mak|Ibu|0111111111|3\.543|103\.42/.test(body) || (dataRequest && /trusted/i.test(url))) sent.push(url);
  });
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByRole('textbox', { name: 'Password' }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('tab', { name: 'Wellbeing' }).click();
  await expect(page.getByRole('heading', { name: 'Wellbeing', exact: true })).toBeVisible();
  // Start from an empty list for this account on this browser.
  await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('unifyd:trusted-contacts:')).forEach((key) => localStorage.removeItem(key)));
}

async function fillContact(page: Page, name: string, relation: string, phone: string) {
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill(name);
  await page.getByRole('radio', { name: relation, exact: true }).click();
  await page.getByRole('textbox', { name: 'Phone number', exact: true }).fill(phone);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
}

test('Get help: add, check, edit and remove My people, kept on this phone only', async ({ page }) => {
  const sent: string[] = [];
  await signInToWellbeing(page, sent);
  await page.getByTestId('mind-get-help').click();
  await expect(page.getByRole('heading', { name: 'Get help', exact: true })).toBeVisible();

  // Empty: the card is first and folded, with the privacy line; opening it shows one Add button.
  const card = page.getByTestId('people-card');
  await expect(card).toContainText('My people');
  await expect(card.getByTestId('people-contact')).toHaveCount(0);
  await expect(card).toContainText('Saved on this phone only.');
  const cardBox = (await card.boundingBox())!;
  const counsellorBox = (await page.locator('[data-testid="help-counsellor"], [data-testid="help-counsellor-general"]').first().boundingBox())!;
  expect(cardBox.y).toBeLessThan(counsellorBox.y);

  // Add: each missing field says what to fix, and a too-short number is refused.
  await expect(card.getByTestId('people-add')).toHaveCount(0);
  await card.getByTestId('people-card-toggle').click();
  await card.getByTestId('people-add').click();
  await expect(page.getByRole('heading', { name: 'Add someone', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Enter a name.')).toBeVisible();
  await expect(page.getByText('Choose who they are.')).toBeVisible();
  await expect(page.getByText('Enter a phone number.')).toBeVisible();
  await fillContact(page, 'Mak', 'Mother', '12');
  await expect(page.getByText('Enter a phone number with 7 to 15 digits.')).toBeVisible();
  await page.getByRole('textbox', { name: 'Phone number', exact: true }).fill('012-345 6789');
  await page.getByRole('button', { name: 'Save', exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Get help', exact: true })).toBeVisible();
  await expect(card.getByTestId('people-contact')).toHaveCount(1);
  await expect(card.getByTestId('people-contact')).toContainText('Mak');
  await expect(card.getByTestId('people-contact')).toContainText('Mother');
  await expect(card.getByTestId('people-contact')).not.toContainText('012-345 6789');
  await expect(card.getByRole('button', { name: 'Call Mak, Mother' })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Message Mak, Mother' })).toBeVisible();

  // Edit keeps the place in the list.
  await card.getByTestId('people-edit-0').click();
  await expect(page.getByRole('heading', { name: 'Edit contact', exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Mak');
  await expect(page.getByRole('radio', { name: 'Mother', exact: true })).toHaveAttribute('aria-checked', 'true');
  // The number is not on Get help, so the editor is where the student checks it.
  await expect(page.getByRole('textbox', { name: 'Phone number', exact: true })).toHaveValue('012-345 6789');
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Ibu');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(card.getByTestId('people-contact')).toHaveCount(1);
  await expect(card.getByTestId('people-contact')).toContainText('Ibu');

  // Up to three people; then Add is replaced by a short note.
  await card.getByTestId('people-add').click();
  await fillContact(page, 'Ali', 'Friend', '0111111111');
  await expect(card.getByTestId('people-contact')).toHaveCount(2);
  await card.getByTestId('people-add').click();
  // As pasted from another app: invisible direction marks around it and a no-break hyphen inside.
  await fillContact(page, 'Siti', 'Sibling', '\u202A+60 18\u2011361 7090\u202C');
  await expect(card.getByTestId('people-contact')).toHaveCount(3);
  await expect(card.getByTestId('people-add')).toHaveCount(0);
  await expect(card.getByTestId('people-full')).toHaveText('You can keep up to 3 people.');
  await expect(card.getByTestId('people-contact').nth(2)).toContainText('Sibling');
  await card.getByTestId('people-edit-2').click();
  await expect(page.getByRole('textbox', { name: 'Phone number', exact: true })).toHaveValue('+60 18-361 7090');
  await page.goBack();

  // Remove asks first, then the list closes up.
  await card.getByTestId('people-edit-0').click();
  await page.getByTestId('contact-remove').click();
  const dialog = page.getByTestId('contact-remove-dialog');
  await expect(dialog).toContainText('Remove Ibu?');
  await dialog.getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByRole('heading', { name: 'Get help', exact: true })).toBeVisible();
  await expect(card.getByTestId('people-contact')).toHaveCount(2);
  await expect(card.getByTestId('people-contact').first()).toContainText('Ali');
  await expect(card.getByTestId('people-add')).toBeVisible();

  // Saved in this browser's storage, never sent anywhere.
  const saved = await page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.startsWith('unifyd:trusted-contacts:')).map(([, value]) => JSON.parse(value) as { name: string }[]));
  expect(saved).toHaveLength(1);
  expect(saved[0].map((contact) => contact.name)).toEqual(['Ali', 'Siti']);
  expect(sent).toEqual([]);
  await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('unifyd:trusted-contacts:')).forEach((key) => localStorage.removeItem(key)));
});

test('Wellbeing page stays clean: no My people card there, and the Get help shortcut leads to it', async ({ page }) => {
  const sent: string[] = [];
  await signInToWellbeing(page, sent);
  // Save one person straight into this browser's storage (the same shape the editor writes), then revisit the tab.
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.includes('auth-token'));
    const userId = key ? (JSON.parse(localStorage.getItem(key)!) as { user?: { id?: string } }).user?.id : undefined;
    if (userId) localStorage.setItem(`unifyd:trusted-contacts:${userId}`, JSON.stringify([{ id: 'e2e-1', name: 'Mak', relation: 'mother', phone: '012-345 6789' }]));
  });
  await page.getByRole('tab', { name: 'Home' }).click();
  await page.getByRole('tab', { name: 'Wellbeing' }).click();
  await expect(page.getByTestId('mind-checkin').filter({ visible: true })).toBeVisible();

  // The page goes straight from the four shortcuts to the check-in.
  await expect(page.getByTestId('people-card').filter({ visible: true })).toHaveCount(0);
  await expect(page.getByText('My people', { exact: true }).filter({ visible: true })).toHaveCount(0);

  // Get help (one tap) opens with My people first; open it, and Call is one more tap.
  await page.getByTestId('mind-get-help').click();
  const card = page.getByTestId('people-card').filter({ visible: true });
  await card.getByTestId('people-card-toggle').click();
  await expect(card.getByTestId('people-contact')).toContainText('Mak');
  await expect(card.getByRole('button', { name: 'Call Mak, Mother' })).toBeVisible();

  expect(sent).toEqual([]);
  await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('unifyd:trusted-contacts:')).forEach((key) => localStorage.removeItem(key)));
});

test('I need help: a ready message to one of My people, opened in WhatsApp and never sent by Unifyd', async ({ page }) => {
  const sent: string[] = [];
  await signInToWellbeing(page, sent);
  // Record links instead of opening them.
  await page.evaluate(() => { const w = window as unknown as { opened: string[] }; w.opened = []; window.open = (url) => { w.opened.push(String(url)); return null; }; });
  await page.getByTestId('mind-get-help').click();
  const sheet = page.getByTestId('need-help-sheet');
  const button = page.getByTestId('need-help');
  expect((await button.boundingBox())!.y).toBeLessThan((await page.getByTestId('people-card').boundingBox())!.y);

  // Nobody saved: the sheet leads to the Add form.
  await button.click();
  await expect(sheet.getByTestId('need-help-empty')).toBeVisible();
  await expect(sheet.getByTestId('need-help-whatsapp')).toHaveCount(0);
  await sheet.getByTestId('need-help-add').click();
  await expect(page.getByRole('heading', { name: 'Add someone', exact: true })).toBeVisible();
  await expect(sheet).toHaveCount(0);
  await fillContact(page, 'Mak', 'Mother', '012-345 6789');
  await expect(page.getByRole('heading', { name: 'Get help', exact: true })).toBeVisible();

  // Back with one person saved: the sheet opens again by itself, the person chosen and the message ready.
  await expect(sheet.getByRole('radio', { name: 'Mak, Mother' })).toHaveAttribute('aria-checked', 'true');
  await expect(sheet.getByTestId('need-help-message')).toHaveText('Hi Mak, I need some help. Can you call me?');

  // Location starts off; turned on, it adds how close, the time and a map link to this message only.
  const toggle = sheet.getByRole('switch', { name: 'Include my location' });
  await expect(toggle).not.toBeChecked();
  await page.context().setGeolocation({ latitude: 3.54321, longitude: 103.4289, accuracy: 18 });
  await page.context().grantPermissions(['geolocation']);
  await toggle.click();
  await expect(sheet.getByTestId('need-help-location-status')).toHaveText('Found, within about 20 m');
  await expect(sheet.getByTestId('need-help-message')).toContainText(/I'm around here \(within about 20 m, \d{1,2}:\d{2}.*\):/);
  await expect(sheet.getByTestId('need-help-link')).toBeVisible();
  await sheet.getByTestId('need-help-whatsapp').click();
  await expect.poll(() => page.evaluate(() => decodeURIComponent((window as unknown as { opened: string[] }).opened[0] ?? '')))
    .toMatch(/^https:\/\/wa\.me\/60123456789\?text=Hi Mak, [\s\S]*\nhttps:\/\/www\.google\.com\/maps\/search\/\?api=1&query=3\.54321%2C103\.42890$/);
  await page.evaluate(() => { (window as unknown as { opened: string[] }).opened = []; });

  // Off removes it again, and the next opening starts off.
  await toggle.click();
  await expect(sheet.getByTestId('need-help-link')).toHaveCount(0);
  await expect(sheet.getByTestId('need-help-message')).toHaveText('Hi Mak, I need some help. Can you call me?');
  await toggle.click();
  await expect(sheet.getByTestId('need-help-link')).toBeVisible();
  await sheet.getByTestId('need-help-close').click();
  await expect(sheet).toHaveCount(0);

  // Two people: the message follows the choice, and WhatsApp gets that person's number.
  await page.getByTestId('people-card-toggle').click();
  await page.getByTestId('people-add').click();
  await fillContact(page, 'Ali', 'Friend', '0111111111');
  await button.click();
  await expect(toggle).not.toBeChecked();
  await sheet.getByRole('radio', { name: 'Ali, Friend' }).click();
  await expect(sheet.getByRole('radio', { name: 'Mak, Mother' })).toHaveAttribute('aria-checked', 'false');
  await expect(sheet.getByTestId('need-help-message')).toHaveText('Hi Ali, I need some help. Can you call me?');
  await sheet.getByTestId('need-help-whatsapp').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { opened: string[] }).opened))
    .toEqual(['https://wa.me/60111111111?text=Hi%20Ali%2C%20I%20need%20some%20help.%20Can%20you%20call%20me%3F']);

  // A browser cannot send SMS, so the sheet says so and keeps the other ways open.
  await sheet.getByTestId('need-help-sms').click();
  await expect(sheet.getByTestId('need-help-problem')).toHaveText('This device cannot send SMS. Try WhatsApp or Call.');
  await expect(sheet.getByRole('button', { name: 'Call Ali, Friend' })).toBeVisible();

  expect(sent).toEqual([]);
  await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('unifyd:trusted-contacts:')).forEach((key) => localStorage.removeItem(key)));
});

test('I need help: location refused, rough, slow or missing never blocks the message', async ({ page, context }) => {
  const sent: string[] = [];
  await signInToWellbeing(page, sent);
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.includes('auth-token'))!;
    const userId = (JSON.parse(localStorage.getItem(key)!) as { user: { id: string } }).user.id;
    localStorage.setItem(`unifyd:trusted-contacts:${userId}`, JSON.stringify([{ id: 'e2e-1', name: 'Mak', relation: 'mother', phone: '012-345 6789' }]));
  });
  await page.getByTestId('mind-get-help').click();
  await page.getByTestId('need-help').click();
  const sheet = page.getByTestId('need-help-sheet');
  const toggle = sheet.getByRole('switch', { name: 'Include my location' });
  const status = sheet.getByTestId('need-help-location-status');
  const message = sheet.getByTestId('need-help-message');
  const plain = 'Hi Mak, I need some help. Can you call me?';

  // Refused: says so, keeps the message, and Turn on tries again.
  await toggle.click();
  await expect(sheet).toContainText('Location is off');
  await expect(status).toHaveText('You can still send the message.');
  await expect(message).toHaveText(plain);
  await expect(sheet.getByTestId('need-help-whatsapp')).toBeEnabled();
  // Rough: an approximate reading is named as one.
  await context.setGeolocation({ latitude: 3.54321, longitude: 103.4289, accuracy: 2400 });
  await context.grantPermissions(['geolocation']);
  await sheet.getByRole('button', { name: 'Turn on location' }).click();
  await expect(status).toHaveText('Rough area only, within about 2.4 km');
  await expect(message).toContainText('within about 2.4 km');
  await toggle.click();

  // No reading: the switch goes back off.
  await page.evaluate(() => { navigator.geolocation.getCurrentPosition = (_ok, fail) => fail?.({ code: 2, message: 'none', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 } as GeolocationPositionError); });
  await toggle.click();
  await expect(status).toHaveText('Could not find you. You can still send the message.');
  await expect(toggle).not.toBeChecked();

  // Slow: says it is still looking after 10 s and stops after 30 s, with the message ready all along.
  await page.evaluate(() => { navigator.geolocation.getCurrentPosition = () => {}; });
  await toggle.click();
  await expect(status).toHaveText('Finding you…');
  await expect(status).toHaveText('Still looking. You can send without it.', { timeout: 15_000 });
  await expect(message).toHaveText(plain);
  await expect(status).toHaveText('Could not find you. You can still send the message.', { timeout: 25_000 });
  await expect(toggle).not.toBeChecked();

  expect(sent).toEqual([]);
  await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('unifyd:trusted-contacts:')).forEach((key) => localStorage.removeItem(key)));
});
