// "My people" (Wellbeing, 2026-12-22): up to three people the student trusts, kept on this phone only.
// Pure helpers (no React Native imports) so the unit tests can load them directly; storage is in trustedContactsStorage.ts.
// The app never calls or messages anyone itself: Call, Message and "I need help" only open the phone's dialler, SMS app or WhatsApp.

export const MAX_TRUSTED_CONTACTS = 3;
export const CONTACT_NAME_MAX = 40;
export const CONTACT_RELATIONS = ['mother', 'father', 'sibling', 'friend', 'other'] as const;
export type ContactRelation = (typeof CONTACT_RELATIONS)[number];

export type TrustedContact = { id: string; name: string; relation: ContactRelation; phone: string };
export type ContactInput = { name: string; relation: ContactRelation | null; phone: string };
export type ContactErrors = { name?: 'required' | 'tooLong'; relation?: 'required'; phone?: 'required' | 'invalid' };

export function isContactRelation(value: unknown): value is ContactRelation {
  return typeof value === 'string' && (CONTACT_RELATIONS as readonly string[]).includes(value);
}

/**
 * A number copied from WhatsApp, Contacts or a web page can carry invisible direction marks, special dashes and
 * no-break spaces that look normal on screen. This gives the same number in plain characters.
 */
export function cleanPhone(phone: string): string {
  return phone
    .replace(/[\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '')
    .replace(/[\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Digits only, with a leading + kept for international numbers: "+60 12-345 6789" → "+60123456789". */
export function dialNumber(phone: string): string {
  const clean = cleanPhone(phone);
  const digits = clean.replace(/\D/g, '');
  return /^\(?\+/.test(clean) ? `+${digits}` : digits;
}

/** A phone number may use spaces, dashes, dots and brackets, and must have 7 to 15 digits (the ITU limit). */
export function isValidPhone(phone: string): boolean {
  const clean = cleanPhone(phone);
  if (!/^\(?\+?[\d\s\-().]+$/.test(clean)) return false;
  const count = clean.replace(/\D/g, '').length;
  return count >= 7 && count <= 15;
}

export function validateContact(input: ContactInput): ContactErrors {
  const errors: ContactErrors = {};
  const name = input.name.trim();
  if (!name) errors.name = 'required';
  else if (name.length > CONTACT_NAME_MAX) errors.name = 'tooLong';
  if (!input.relation) errors.relation = 'required';
  if (!cleanPhone(input.phone)) errors.phone = 'required';
  else if (!isValidPhone(input.phone)) errors.phone = 'invalid';
  return errors;
}

export const hasContactErrors = (errors: ContactErrors) => Boolean(errors.name || errors.relation || errors.phone);

export const telUrl = (contact: Pick<TrustedContact, 'phone'>) => `tel:${dialNumber(contact.phone)}`;
export const smsUrl = (contact: Pick<TrustedContact, 'phone'>) => `sms:${dialNumber(contact.phone)}`;

/**
 * The number as WhatsApp links need it: the country code and digits only. A number without a country code is Malaysian:
 * "012-345 6789", "+60 (0)12-345 6789" and "0060 12-345 6789" all give "60123456789".
 */
export function whatsAppNumber(phone: string): string {
  const dial = dialNumber(phone);
  const international = dial.startsWith('+') ? dial.slice(1) : dial.startsWith('00') ? dial.slice(2) : null;
  if (international === null && dial.startsWith('0')) return `60${dial.slice(1)}`;
  return (international ?? dial).replace(/^600/, '60');
}

/** Opens a WhatsApp chat with the message filled in; the student still presses Send. */
export const whatsAppUrl = (contact: Pick<TrustedContact, 'phone'>, message: string) => `https://wa.me/${whatsAppNumber(contact.phone)}?text=${encodeURIComponent(message)}`;

/** A Google Maps link to one point (no API key). Five decimals is about one metre. */
export const mapUrl = (latitude: number, longitude: number) => `https://www.google.com/maps/search/?api=1&query=${latitude.toFixed(5)}%2C${longitude.toFixed(5)}`;

/** How close a reading is, always rounded up so it never promises too much: "20 m", "1.5 km". Null when the phone gives no figure. */
export function areaLabel(metres: number | null | undefined): string | null {
  if (typeof metres !== 'number' || !Number.isFinite(metres) || metres <= 0) return null;
  const rounded = Math.ceil(metres / 10) * 10;
  return rounded < 1000 ? `${rounded} m` : `${Math.ceil(metres / 100) / 10} km`;
}

/** A reading this wide (500 m or more) is only a rough area, as when the student shares an approximate location. */
export const isRoughArea = (metres: number | null | undefined) => typeof metres === 'number' && metres >= 500;

/** Reads the saved list; anything broken or extra is dropped, so a bad entry can never stop the help screen from showing. */
export function parseTrustedContacts(raw: string | null): TrustedContact[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    const contacts: TrustedContact[] = [];
    for (const item of value) {
      if (!item || typeof item !== 'object') continue;
      const { id, name, relation, phone } = item as Record<string, unknown>;
      if (typeof id !== 'string' || !id || typeof name !== 'string' || typeof phone !== 'string' || !isContactRelation(relation)) continue;
      if (hasContactErrors(validateContact({ name, relation, phone })) || contacts.some((contact) => contact.id === id)) continue;
      contacts.push({ id, name: name.trim(), relation, phone: cleanPhone(phone) });
      if (contacts.length === MAX_TRUSTED_CONTACTS) break;
    }
    return contacts;
  } catch { return []; }
}

/** Adds (no id) or replaces (matching id) one contact; a fourth is refused. Returns null when the input is not valid or the list is full. */
export function upsertContact(list: readonly TrustedContact[], input: ContactInput, id: string | null, newId: () => string): TrustedContact[] | null {
  if (hasContactErrors(validateContact(input)) || !input.relation) return null;
  const clean = { name: input.name.trim(), relation: input.relation, phone: cleanPhone(input.phone) };
  if (id && list.some((contact) => contact.id === id)) return list.map((contact) => contact.id === id ? { id, ...clean } : contact);
  if (list.length >= MAX_TRUSTED_CONTACTS) return null;
  return [...list, { id: newId(), ...clean }];
}

export const removeContact = (list: readonly TrustedContact[], id: string) => list.filter((contact) => contact.id !== id);
