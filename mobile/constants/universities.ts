import { COMPUTING_FACULTY_ID, UMPSA_FACULTIES, UMPSA_NAME } from '@/constants/umpsa-academic-catalog';

const COMPUTING_FACULTY_LABEL = UMPSA_FACULTIES.find((faculty) => faculty.id === COMPUTING_FACULTY_ID)!.label;

/**
 * University choices (owner decision 2026-12-09). Only UMPSA is tailored for now (faculty and programme catalogue,
 * counsellor card); every other university gets typed faculty and programme and the national help lines. To tailor
 * another university later, give it a catalogue and check `isTailoredUniversity`. Official names are not translated;
 * the label adds the short name so the search finds "UTM" as well as "Teknologi". The saved value is `name`.
 */
export type University = { id: string; name: string; short: string };

export const UMPSA_ID = 'umpsa';
export const OTHER_UNIVERSITY_ID = 'other';

const PUBLIC_UNIVERSITIES: University[] = [
  { id: 'iium', name: 'International Islamic University Malaysia', short: 'IIUM' },
  { id: 'ukm', name: 'Universiti Kebangsaan Malaysia', short: 'UKM' },
  { id: 'um', name: 'Universiti Malaya', short: 'UM' },
  { id: 'umk', name: 'Universiti Malaysia Kelantan', short: 'UMK' },
  { id: 'unimap', name: 'Universiti Malaysia Perlis', short: 'UniMAP' },
  { id: 'ums', name: 'Universiti Malaysia Sabah', short: 'UMS' },
  { id: 'unimas', name: 'Universiti Malaysia Sarawak', short: 'UNIMAS' },
  { id: 'umt', name: 'Universiti Malaysia Terengganu', short: 'UMT' },
  { id: 'upsi', name: 'Universiti Pendidikan Sultan Idris', short: 'UPSI' },
  { id: 'upnm', name: 'Universiti Pertahanan Nasional Malaysia', short: 'UPNM' },
  { id: 'upm', name: 'Universiti Putra Malaysia', short: 'UPM' },
  { id: 'usim', name: 'Universiti Sains Islam Malaysia', short: 'USIM' },
  { id: 'usm', name: 'Universiti Sains Malaysia', short: 'USM' },
  { id: 'unisza', name: 'Universiti Sultan Zainal Abidin', short: 'UniSZA' },
  { id: 'utem', name: 'Universiti Teknikal Malaysia Melaka', short: 'UTeM' },
  { id: 'uitm', name: 'Universiti Teknologi MARA', short: 'UiTM' },
  { id: 'utm', name: 'Universiti Teknologi Malaysia', short: 'UTM' },
  { id: 'uthm', name: 'Universiti Tun Hussein Onn Malaysia', short: 'UTHM' },
  { id: 'uum', name: 'Universiti Utara Malaysia', short: 'UUM' },
];

const PRIVATE_UNIVERSITIES: University[] = [
  { id: 'apu', name: 'Asia Pacific University of Technology & Innovation', short: 'APU' },
  { id: 'curtin', name: 'Curtin University Malaysia', short: 'Curtin' },
  { id: 'hwum', name: 'Heriot-Watt University Malaysia', short: 'HWUM' },
  { id: 'inti', name: 'INTI International University', short: 'INTI' },
  { id: 'imu', name: 'International Medical University', short: 'IMU' },
  { id: 'msu', name: 'Management and Science University', short: 'MSU' },
  { id: 'monash', name: 'Monash University Malaysia', short: 'Monash' },
  { id: 'mmu', name: 'Multimedia University', short: 'MMU' },
  { id: 'segi', name: 'SEGi University', short: 'SEGi' },
  { id: 'sunway', name: 'Sunway University', short: 'Sunway' },
  { id: 'swinburne', name: 'Swinburne University of Technology Sarawak Campus', short: 'Swinburne' },
  { id: 'taylors', name: "Taylor's University", short: "Taylor's" },
  { id: 'ucsi', name: 'UCSI University', short: 'UCSI' },
  { id: 'unikl', name: 'Universiti Kuala Lumpur', short: 'UniKL' },
  { id: 'unisel', name: 'Universiti Selangor', short: 'UNISEL' },
  { id: 'uniten', name: 'Universiti Tenaga Nasional', short: 'UNITEN' },
  { id: 'utp', name: 'Universiti Teknologi PETRONAS', short: 'UTP' },
  { id: 'utar', name: 'Universiti Tunku Abdul Rahman', short: 'UTAR' },
  { id: 'nottingham', name: 'University of Nottingham Malaysia', short: 'UNM' },
  { id: 'xmum', name: 'Xiamen University Malaysia', short: 'XMUM' },
];

/** UMPSA first (the tailored one), then public and private universities A to Z. "Other" is added by the picker. */
export const UNIVERSITIES: readonly University[] = [{ id: UMPSA_ID, name: UMPSA_NAME, short: 'UMPSA' }, ...PUBLIC_UNIVERSITIES, ...PRIVATE_UNIVERSITIES];

export const universityLabel = (university: University) => `${university.name} (${university.short})`;

/** The listed university for a saved name, or undefined for a typed ("Other") name. */
export function universityForName(name: string | null | undefined) {
  return UNIVERSITIES.find((university) => university.name === name?.trim());
}

/**
 * Whether the app has UMPSA's catalogue and support for this saved university. Profiles saved before 2026-12-09 had
 * no choice and an empty value counts as UMPSA, as the app only offered UMPSA then.
 */
export function isTailoredUniversity(name: string | null | undefined) {
  return !name?.trim() || name.trim() === UMPSA_NAME;
}

/**
 * Whether the subject catalogue (`catalog_courses`, UMPSA Faculty of Computing only) fits this student. Everyone else
 * adds their own subjects and types the session. An empty faculty counts as Computing, as for the university above.
 */
export function hasCourseCatalogue(university: string | null | undefined, faculty: string | null | undefined) {
  if (!isTailoredUniversity(university)) return false;
  const label = faculty?.trim();
  return !label || label === COMPUTING_FACULTY_LABEL;
}
