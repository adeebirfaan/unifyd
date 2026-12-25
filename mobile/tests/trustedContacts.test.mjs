import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CONTACT_RELATIONS, MAX_TRUSTED_CONTACTS, dialNumber, isValidPhone, parseTrustedContacts, removeContact, smsUrl, telUrl, upsertContact, validateContact,
  areaLabel, isRoughArea, mapUrl, whatsAppNumber, whatsAppUrl,
} from '../lib/trustedContacts.ts';

const mum = { id: 'a', name: 'Mak', relation: 'mother', phone: '012-345 6789' };
let counter = 0;
const newId = () => `id-${++counter}`;

test('five relations, at most three people', () => {
  assert.deepEqual([...CONTACT_RELATIONS], ['mother', 'father', 'sibling', 'friend', 'other']);
  assert.equal(MAX_TRUSTED_CONTACTS, 3);
});

test('phone numbers: separators allowed, 7 to 15 digits, + kept for dialling', () => {
  assert.equal(isValidPhone('012-345 6789'), true);
  assert.equal(isValidPhone('+60 12-345 6789'), true);
  assert.equal(isValidPhone('(03) 7627.2929'), true);
  assert.equal(isValidPhone('999'), false);
  assert.equal(isValidPhone('1234567890123456'), false);
  assert.equal(isValidPhone('012-abc-6789'), false);
  assert.equal(isValidPhone('60+123456789'), false);
  assert.equal(dialNumber(' +60 12-345 6789 '), '+60123456789');
  assert.equal(telUrl(mum), 'tel:0123456789');
  assert.equal(smsUrl(mum), 'sms:0123456789');
});

test('pasted phone numbers: invisible marks, special dashes and no-break spaces are cleaned before checking and saving', () => {
  const pasted = ['+60 18-361 7090', '\u202A+60 18-361 7090\u202C', '\u2068+60\u00A018\u2011361\u00A07090\u2069', '\u200E+60 18\u2013361 7090\n', '(+60) 18-361 7090'];
  for (const phone of pasted) {
    assert.equal(isValidPhone(phone), true, JSON.stringify(phone));
    assert.equal(dialNumber(phone), '+60183617090', JSON.stringify(phone));
    assert.equal(whatsAppNumber(phone), '60183617090', JSON.stringify(phone));
  }
  for (const phone of pasted.slice(0, 4)) {
    assert.equal(upsertContact([], { name: 'Ali', relation: 'friend', phone }, null, () => 'x')[0].phone, '+60 18-361 7090');
  }
  assert.deepEqual(validateContact({ name: 'Ali', relation: 'friend', phone: '\u202A\u202C' }), { phone: 'required' });
  assert.equal(isValidPhone('\u202A+60 18-abc 7090\u202C'), false);
});

test('WhatsApp numbers carry the country code; one without it is Malaysian', () => {
  for (const phone of ['012-345 6789', '+60 12-345 6789', '60123456789', '+60 (0)12-345 6789', '0060 12-345 6789']) assert.equal(whatsAppNumber(phone), '60123456789', phone);
  assert.equal(whatsAppNumber('+65 9123 4567'), '6591234567');
  assert.equal(whatsAppUrl(mum, 'Hi Mak & Abah, call me?'), 'https://wa.me/60123456789?text=Hi%20Mak%20%26%20Abah%2C%20call%20me%3F');
});

test('the map link and how close it is, never rounded down', () => {
  assert.equal(mapUrl(3.543210987, 103.4289), 'https://www.google.com/maps/search/?api=1&query=3.54321%2C103.42890');
  assert.deepEqual([4.2, 20, 20.1, 990, 991, 1001, 5000].map(areaLabel), ['10 m', '20 m', '30 m', '990 m', '1 km', '1.1 km', '5 km']);
  for (const none of [null, undefined, 0, -1, Number.NaN]) assert.equal(areaLabel(none), null);
  assert.deepEqual([null, 20, 499, 500, 3000].map(isRoughArea), [false, false, false, true, true]);
});

test('validation names each missing or wrong field', () => {
  assert.deepEqual(validateContact({ name: ' ', relation: null, phone: '' }), { name: 'required', relation: 'required', phone: 'required' });
  assert.deepEqual(validateContact({ name: 'x'.repeat(41), relation: 'friend', phone: '12' }), { name: 'tooLong', phone: 'invalid' });
  assert.deepEqual(validateContact({ name: 'Ali', relation: 'friend', phone: '0123456789' }), {});
});

test('the saved list survives bad data: broken JSON, bad entries, duplicates and extras are dropped', () => {
  assert.deepEqual(parseTrustedContacts(null), []);
  assert.deepEqual(parseTrustedContacts('{not json'), []);
  assert.deepEqual(parseTrustedContacts('{"a":1}'), []);
  const raw = JSON.stringify([
    { ...mum, name: '  Mak  ' }, mum, { id: 'b', name: 'Abah', relation: 'uncle', phone: '0123456789' }, { id: 'c', name: '', relation: 'friend', phone: '0123456789' },
    null, { id: 'd', name: 'Ali', relation: 'friend', phone: '0111111111' }, { id: 'e', name: 'Siti', relation: 'sibling', phone: '0122222222' },
    { id: 'f', name: 'Extra', relation: 'other', phone: '0133333333' },
  ]);
  assert.deepEqual(parseTrustedContacts(raw).map((contact) => contact.id), ['a', 'd', 'e']);
  assert.equal(parseTrustedContacts(raw)[0].name, 'Mak');
});

test('add, edit and remove; a fourth person or invalid input is refused', () => {
  const one = upsertContact([], { name: ' Mak ', relation: 'mother', phone: ' 012-345 6789 ' }, null, newId);
  assert.deepEqual(one, [{ id: 'id-1', name: 'Mak', relation: 'mother', phone: '012-345 6789' }]);
  const edited = upsertContact(one, { name: 'Ibu', relation: 'mother', phone: '0123456789' }, 'id-1', newId);
  assert.deepEqual(edited, [{ id: 'id-1', name: 'Ibu', relation: 'mother', phone: '0123456789' }]);
  assert.equal(upsertContact(one, { name: '', relation: 'mother', phone: '0123456789' }, null, newId), null);
  const three = upsertContact(upsertContact(edited, { name: 'Ali', relation: 'friend', phone: '0111111111' }, null, newId), { name: 'Siti', relation: 'sibling', phone: '0122222222' }, null, newId);
  assert.equal(three.length, 3);
  assert.equal(upsertContact(three, { name: 'Extra', relation: 'other', phone: '0133333333' }, null, newId), null);
  // Editing still works when the list is full.
  assert.equal(upsertContact(three, { name: 'Ali B', relation: 'friend', phone: '0111111111' }, three[1].id, newId)[1].name, 'Ali B');
  assert.deepEqual(removeContact(three, 'id-1').map((contact) => contact.name), ['Ali', 'Siti']);
});
