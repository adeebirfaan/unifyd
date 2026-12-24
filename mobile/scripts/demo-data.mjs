/**
 * Sample data for ONE test account, saved through the normal app API (signed in as that account, so row-level
 * security applies). Run from `mobile/`:
 *   node --env-file=.env --env-file=.env.test scripts/demo-data.mjs seed
 *   node --env-file=.env --env-file=.env.test scripts/demo-data.mjs clear
 * Situations (one at a time; choosing another, or `off`, puts everything back first):
 *   ... scripts/demo-data.mjs scene reminders | busy | budget-near | budget-over | stress | streak | calm | mood-1 to mood-5 | off
 * Account: only the test account in `.env.test` (E2E_TEST_EMAIL / E2E_TEST_PASSWORD); there is no way to name another one.
 * Clear before running e2e tests: many specs expect that account to be empty.
 *
 * Every added row's id is written to the git-ignored `local-data/demo/`, and `clear` deletes only those ids.
 * A sample bill that later got more people in the app is kept, because deleting it would delete them too.
 * The app may not back-date mood check-ins, so `seed` saves today's and writes earlier ones to a SQL file for the owner.
 */
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { createClient } from '@supabase/supabase-js';

import { addSticker, addTextBox, emptyLayout, toRow } from '../lib/journal.ts';
import { STREAK_MILESTONES, activeDays, dayKey } from '../lib/streaks.ts';

process.env.TZ = 'Asia/Kuala_Lumpur';

const env = process.env;
const mode = process.argv[2];
const SCENES = ['reminders', 'busy', 'budget-near', 'budget-over', 'stress', 'streak', 'calm', 'mood-1', 'mood-2', 'mood-3', 'mood-4', 'mood-5', 'off'];
const sceneName = process.argv[3];
if (!['seed', 'clear', 'scene'].includes(mode) || (mode === 'scene' && !SCENES.includes(sceneName))) throw new Error(`Use: demo-data.mjs seed | clear | scene <${SCENES.join(' | ')}>`);
const credentials = { email: env.E2E_TEST_EMAIL, password: env.E2E_TEST_PASSWORD };
if (!env.EXPO_PUBLIC_SUPABASE_URL || !env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || !credentials.email || !credentials.password) throw new Error('Configuration is incomplete.');
const db = createClient(env.EXPO_PUBLIC_SUPABASE_URL, env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const signIn = await db.auth.signInWithPassword(credentials);
if (signIn.error || !signIn.data.user) throw new Error('Could not sign in to the test account.');
const user_id = signIn.data.user.id;

const folder = fileURLToPath(new URL('../../local-data/demo/', import.meta.url));
const recordFile = `${folder}${user_id}.json`;
const moodFile = `${folder}past-moods-${user_id}.sql`;

// Dates are Malaysian (UTC+8, no daylight saving).
const day = (offset) => new Date(Date.now() + 8 * 3600e3 + offset * 86400e3).toISOString().slice(0, 10);
const at = (offset, time) => new Date(`${day(offset)}T${time}:00+08:00`).toISOString();
const monthStart = (back) => { const [y, m] = day(0).split('-').map(Number); return new Date(Date.UTC(y, m - 1 - back, 1)).toISOString().slice(0, 10); };
const monday = (back = 0) => day(-((new Date(`${day(0)}T00:00:00Z`).getUTCDay() + 6) % 7) - 7 * back);

// Children before parents, so nothing is unlinked on the way.
const CLEAR_ORDER = ['focus_sessions', 'timetable_entries', 'student_semester_courses', 'tasks', 'split_bills', 'expenses', 'budgets', 'subscriptions', 'mood_entries', 'journal_entries'];

const readRecord = () => JSON.parse(readFileSync(recordFile, 'utf8'));
const saveRecord = (record) => writeFileSync(recordFile, JSON.stringify(record, null, 1));

/** The sample bills with nobody added since. Seeding saves a bill's people within seconds of the bill; anyone later was added in the app. */
async function untouchedBills(ids) {
  const { data, error } = await db.from('split_bills').select('id,created_at,split_bill_participants(created_at)').in('id', ids).eq('user_id', user_id);
  if (error) throw new Error(`split_bills: ${error.message}`);
  const kept = data.filter((bill) => bill.split_bill_participants.some((person) => Date.parse(person.created_at) - Date.parse(bill.created_at) > 120e3));
  if (kept.length) console.log(`split_bills: kept ${kept.length} with people you added; delete them in the app if you do not need them`);
  return data.filter((bill) => !kept.includes(bill)).map(({ id }) => id);
}

/** Deletes exactly the recorded ids. */
async function removeRows(record) {
  for (const table of CLEAR_ORDER) {
    let ids = record[table] ?? [];
    if (ids.length && table === 'split_bills') ids = await untouchedBills(ids);
    if (!ids.length) continue;
    let removed = 0;
    for (let i = 0; i < ids.length; i += 50) {
      const { data, error } = await db.from(table).delete().in('id', ids.slice(i, i + 50)).eq('user_id', user_id).select('id');
      if (error) throw new Error(`${table}: ${error.message}`);
      removed += data.length;
    }
    console.log(`${table}: removed ${removed}`);
  }
}

// What tells one sample row from another, to find rows again after an interrupted run.
const MARKS = ['title', 'name', 'course_code', 'note', 'amount', 'started_at', 'period_type', 'period_start', 'expense_date', 'day_of_week'];

/**
 * An interrupted run may have saved rows whose ids never came back (the app may not choose ids itself). Finds the rows
 * created since that request with the same values, and records them so they can be removed.
 */
async function recoverPending(record) {
  if (!record.pending) return;
  const { table, since, rows, scene } = record.pending;
  const marks = Object.keys(rows[0]);
  const { data, error } = await db.from(table).select(['id', ...marks].join(',')).eq('user_id', user_id).gte('created_at', since);
  if (error) throw new Error(`${table}: ${error.message}`);
  const target = scene ? record.scene.added : record;
  const known = new Set(target[table] ?? []);
  const left = data.filter(({ id }) => !known.has(id));
  const found = rows.flatMap((row) => {
    const index = left.findIndex((saved) => marks.every((key) => same(saved[key], row[key])));
    return index < 0 ? [] : [left.splice(index, 1)[0].id];
  });
  target[table] = [...known, ...found];
  delete record.pending;
  saveRecord(record);
  if (found.length) console.log(`${table}: found ${found.length} from an interrupted run`);
}

/** Saves rows in one request (all or nothing). What is being added is noted first, then replaced by the ids that come back. */
async function addRows(record, target, table, rows) {
  // A minute of slack, because the database's clock and this computer's may differ a little.
  record.pending = { table, since: new Date(Date.now() - 60e3).toISOString(), scene: target !== record, rows: rows.map((row) => Object.fromEntries(MARKS.filter((key) => key in row).map((key) => [key, row[key]]))) };
  saveRecord(record);
  const { data, error } = await db.from(table).insert(rows.map((row) => ({ user_id, ...row }))).select('id');
  if (error) throw new Error(`${table}: ${error.message}`);
  target[table] = [...(target[table] ?? []), ...data.map(({ id }) => id)];
  delete record.pending;
  saveRecord(record);
  console.log(`${table}: added ${data.length}`);
  return rows.map((row, index) => ({ ...row, id: data[index].id }));
}

async function clear() {
  if (!existsSync(recordFile)) { console.log('No sample data is recorded for this account.'); return; }
  await recoverPending(readRecord());
  await endScene();
  await removeRows(readRecord());
  rmSync(recordFile);
  rmSync(moodFile, { force: true });
}

async function seed() {
  if (existsSync(recordFile)) throw new Error('This account already has sample data. Run "clear" first.');
  mkdirSync(folder, { recursive: true });
  const record = {};
  const add = (table, rows) => addRows(record, record, table, rows);
  const updateAll = async (table, changes) => {
    const results = await Promise.all(changes.map(([id, values]) => db.from(table).update(values).eq('id', id).eq('user_id', user_id)));
    const failed = results.find(({ error }) => error);
    if (failed) throw new Error(`${table}: ${failed.error.message}`);
  };

  // Subjects and weekly classes: a full first semester and a lighter second one
  const wanted = [[1, ['BCS2243', 'BCI1153', 'BCN2023', 'BCS2173', 'BCS3143']], [2, ['BCI3363', 'BCI3333', 'BCN3243', 'BCI3302']]];
  const subjects = [];
  for (const [term, codes] of wanted) {
    const semester = { academic_session: '2026/2027', semester: term };
    const catalog = await db.from('catalog_courses').select('id,course_code,course_name').match(semester).eq('faculty_code', 'FK').in('course_code', codes).order('id');
    if (catalog.error) throw new Error(catalog.error.message);
    for (const code of codes) {
      const course = catalog.data.find((row) => row.course_code === code);
      if (!course) throw new Error(`Course ${code} is not in the catalogue.`);
      subjects.push({ ...semester, catalog_course_id: course.id, course_code: code, course_name: course.course_name, credit_hours: Number(code.at(-1)), is_custom: false });
    }
  }
  const [web, database, security, hci, project, mobileApp, learning, cloud, practice] = await add('student_semester_courses', subjects);
  const lesson = (course, day_of_week, start_time, end_time, location, section_label) => ({
    academic_session: course.academic_session, semester: course.semester, student_semester_course_id: course.id, course_code: course.course_code, course_name: course.course_name,
    day_of_week, start_time, end_time, location, section_label, entry_source: 'manual',
  });
  await add('timetable_entries', [
    lesson(web, 1, '08:00', '10:00', 'Lecture Hall 1', '01'), lesson(database, 1, '14:00', '16:00', 'Computer Lab 3', '02'),
    lesson(security, 2, '10:00', '12:00', 'Lecture Hall 2', '01'), lesson(hci, 2, '14:00', '16:00', 'Tutorial Room 5', '01'),
    // Back to back all day, then an evening class
    lesson(web, 3, '09:00', '11:00', 'Computer Lab 1', '01'), lesson(database, 3, '11:00', '13:00', 'Computer Lab 3', '02'),
    lesson(project, 3, '14:00', '16:00', 'Tutorial Room 2', '03'), lesson(security, 3, '20:00', '21:30', 'Online', '01'),
    lesson(database, 4, '10:00', '12:00', 'Lecture Hall 1', '02'), lesson(hci, 4, '15:00', '16:00', 'Tutorial Room 5', '01'),
    lesson(security, 5, '09:00', '11:00', 'Computer Lab 2', '01'), lesson(project, 6, '09:00', '12:00', null, null),
    lesson(mobileApp, 1, '10:00', '12:00', 'Computer Lab 4', '01'), lesson(learning, 2, '08:00', '10:00', 'Lecture Hall 3', '01'),
    lesson(cloud, 2, '14:00', '17:00', 'Computer Lab 2', '02'), lesson(mobileApp, 4, '09:00', '11:00', 'Computer Lab 4', '01'),
    lesson(practice, 4, '14:00', '16:00', 'Tutorial Room 1', '01'), lesson(learning, 5, '10:00', '12:00', 'Computer Lab 1', '01'),
  ]);

  // Tasks: new tasks start pending, then progress is set, as in the app
  const label = (course) => `${course.course_code} — ${course.course_name}`;
  // [course, title, notes, due in days, time, priority, status, completed in days, reminder minutes (60 when left out)]
  const taskList = [
    [web, 'Build the login page prototype', 'HTML, CSS and form checks.', -12, '23:59', 'high', 'completed', -13],
    [security, 'Quiz 2 revision', 'Chapters 4 to 6.', -8, '10:00', 'medium', 'completed', -9],
    [database, 'Lab 6: SQL joins', null, -5, '17:00', 'medium', 'completed', -5],
    [hci, 'Interview two users', 'Ask about how they plan their week.', -2, '18:00', 'low', 'completed', -3],
    [web, 'Submit web project report', 'PDF with screenshots, one per group.', 1, '23:59', 'high', 'ongoing', null, 1440],
    [database, 'Finish the ER diagram', 'Check the many-to-many tables.', 2, '17:00', 'high', 'pending', null],
    [hci, 'Usability test slides', 'Ten slides at most.', 4, '12:00', 'medium', 'ongoing', null],
    [security, 'Read the case study on phishing', null, 6, '20:00', 'low', 'pending', null, 0],
    [project, 'Update the Gantt chart', 'Add the testing phase.', 8, '17:00', 'medium', 'pending', null, 1440],
    [database, 'Study for the final exam', 'Do three past papers.', 16, '09:00', 'high', 'pending', null, 1440],
    // Edge cases: overdue, due tonight, no reminder, a very long title, two at the same minute, far away
    [project, 'Send the meeting minutes', 'Ali is waiting for these.', -1, '17:00', 'medium', 'pending', null],
    [security, 'Post in the class forum', null, 0, '23:30', 'low', 'pending', null, 0],
    [hci, 'Print the consent forms', null, 3, '10:00', 'low', 'pending', null, null],
    [web, 'Prepare the final presentation, rehearse it twice with the whole group and book the discussion room', 'Everyone speaks for two minutes.\nBring the HDMI adapter.\nCheck the projector the day before.', 9, '14:00', 'high', 'pending', null, 1440],
    [database, 'Upload the group peer review', null, 9, '14:00', 'medium', 'pending', null],
    [project, 'Choose a final year project title', 'Shortlist three ideas.', 45, '17:00', 'low', 'pending', null, 1440],
    // Earlier work, some of it finished late
    [web, 'Lab 1: HTML forms', null, -75, '17:00', 'low', 'completed', -76], [database, 'Lab 1: Create tables', null, -70, '17:00', 'low', 'completed', -70],
    [security, 'Quiz 1', 'Chapters 1 to 3.', -62, '10:00', 'high', 'completed', -63], [hci, 'Sketch three app ideas', null, -55, '12:00', 'medium', 'completed', -53],
    [project, 'Write the project proposal', 'Two pages.', -48, '23:59', 'high', 'completed', -48], [web, 'Lab 3: CSS grid', null, -42, '17:00', 'medium', 'completed', -43],
    [database, 'Midterm test', null, -36, '09:00', 'high', 'completed', -36], [security, 'Password policy report', null, -30, '23:59', 'medium', 'completed', -28],
    [hci, 'Midterm presentation', null, -26, '11:00', 'high', 'completed', -26], [project, 'Risk table draft', null, -21, '17:00', 'low', 'completed', -22],
    [web, 'Lab 5: JavaScript events', null, -18, '17:00', 'medium', 'completed', -18],
  ];
  const tasks = await add('tasks', taskList.map(([course, title, description, due, time, priority, , , reminder = 60]) => ({
    title, subject: label(course), description, deadline: at(due, time), priority, reminder_offset_minutes: reminder,
  })));
  await updateAll('tasks', tasks.flatMap((task, index) => {
    const [, , , , , , status, done] = taskList[index];
    return status === 'pending' ? [] : [[task.id, { status, completed_at: done === null ? null : at(done, '16:30') }]];
  }));

  // Focus rounds: [days ago, start, preset, planned minutes, focused minutes, course, task index, reflection]
  const rounds = [
    [-13, '20:00', 'classic', 25, 25, web, 0, 'great'], [-13, '20:30', 'classic', 25, 25, web, 0, 'okay'],
    [-11, '21:00', 'deep', 50, 50, security, 1, 'great'], [-9, '20:15', 'classic', 25, 25, security, 1, 'tired'],
    [-8, '16:00', 'quick', 15, 15, hci, null, 'okay'], [-6, '20:30', 'deep', 50, 50, database, 2, 'struggled'],
    [-5, '14:30', 'classic', 25, 25, database, 2, 'great'], [-4, '21:00', 'classic', 25, 14, hci, 3, null],
    [-3, '15:00', 'classic', 25, 25, hci, 3, 'okay'], [-2, '20:00', 'deep', 50, 50, web, 4, 'great'],
    [-1, '20:00', 'classic', 25, 25, web, 4, 'okay'], [-1, '20:35', 'classic', 25, 25, database, 5, 'great'],
    // Earlier weeks: a custom length, a round with no subject, and one stopped early
    [-19, '20:00', 'custom', 40, 40, web, 26, 'okay'], [-19, '21:00', 'classic', 25, 25, web, 26, 'great'], [-22, '15:00', 'classic', 25, 25, project, 25, 'okay'],
    [-24, '20:30', 'deep', 50, 31, database, null, null], [-27, '20:00', 'deep', 50, 50, hci, 24, 'great'], [-28, '21:00', 'classic', 25, 25, null, null, 'tired'],
    [-31, '20:00', 'classic', 25, 25, security, 23, 'okay'], [-37, '19:30', 'deep', 50, 50, database, 22, 'struggled'], [-38, '19:30', 'deep', 50, 50, database, 22, 'okay'],
    [-39, '20:00', 'deep', 50, 50, database, 22, 'great'], [-43, '16:00', 'quick', 15, 15, web, 21, 'great'], [-49, '21:00', 'classic', 25, 25, project, 20, 'okay'],
    [-54, '15:00', 'classic', 25, 25, hci, 19, 'great'], [-63, '20:00', 'deep', 50, 50, security, 18, 'okay'], [-70, '14:00', 'classic', 25, 25, database, 17, 'great'],
  ];
  const focus = await add('focus_sessions', rounds.map(([ago, time, preset, planned, minutes, course, task]) => ({
    id: randomUUID(), semester_course_id: course?.id ?? null, subject_label: course ? label(course) : null, task_id: task === null ? null : tasks[task].id, task_title: task === null ? null : tasks[task].title,
    preset, planned_focus_seconds: planned * 60, focus_seconds: minutes * 60, round_number: 1, started_at: at(ago, time),
    ended_at: new Date(new Date(at(ago, time)).getTime() + minutes * 60e3).toISOString(), status: minutes === planned ? 'completed' : 'partial',
  })));
  await updateAll('focus_sessions', focus.flatMap((round, index) => (rounds[index][7] ? [[round.id, { reflection: rounds[index][7] }]] : [])));

  // Money: about three and a half months of student spending
  const meals = [['Nasi ayam', 7.5], ['Roti canai and teh tarik', 4.2], ['Mee goreng', 6.5], ['Nasi campur', 8], ['Nasi lemak', 5], ['Chicken chop', 13.9], ['Iced latte', 9.9]];
  const extras = [
    [-1, 'Printing web report', 6.4, 'academic_materials'], [-2, 'Grab to town', 14, 'transport'], [-4, 'Laundry', 8, 'personal'], [-6, 'Petrol', 25, 'transport'],
    [-7, 'Shampoo and soap', 21.6, 'personal'], [-9, 'Notebook and pens', 15.9, 'academic_materials'], [-11, 'Birthday gift for Aina', 30, 'other'], [-13, 'Petrol', 25, 'transport'],
    [-15, 'Movie ticket', 18, 'personal'], [-18, 'Laundry', 8, 'personal'], [-20, 'Bus ticket home', 28.5, 'transport'], [-24, 'USB drive', 24.9, 'academic_materials'],
    [-27, 'Petrol', 25, 'transport'], [-30, 'Club fee', 15, 'other'], [-33, 'Haircut', 15, 'personal'], [-36, 'Database textbook', 48, 'academic_materials'], [-40, 'Petrol', 25, 'transport'],
    [0, 'Photocopy', 0.8, 'academic_materials'], [-1, 'Bus fare', 1.5, 'transport'], [-1, 'Toothpaste', 7.9, 'personal'], [-5, 'Donation', 10, 'other', 'Flood relief at the mosque.'],
    [-44, 'Laundry', 8, 'personal'], [-47, 'Badminton court', 12, 'personal', 'Split with three friends.'], [-50, 'Petrol', 25, 'transport'], [-53, 'Calculator', 59, 'academic_materials'],
    [-57, 'Phone screen repair', 280, 'personal', 'Dropped it on the stairs. Warranty until next year.'], [-60, 'Bus ticket home', 28.5, 'transport'], [-64, 'Petrol', 25, 'transport'],
    [-68, 'Lab coat', 35, 'academic_materials'], [-72, 'Haircut', 15, 'personal'], [-76, 'Petrol', 25, 'transport'], [-81, 'Hostel key deposit', 50, 'other'],
    [-85, 'Pillow and bedsheet', 64.9, 'personal'], [-89, 'Petrol', 25, 'transport'], [-93, 'Semester notes bundle', 42, 'academic_materials'], [-98, 'Grab from the bus station', 18, 'transport'],
  ].map(([ago, title, amount, category, notes = null]) => ({ title, amount, category, expense_date: day(ago), notes }));
  const food = Array.from({ length: 105 }, (_, ago) => ago).filter((ago) => ago % 5 !== 3).map((ago) => {
    const [title, amount] = meals[(ago * 3) % meals.length];
    return { title, amount, category: 'food', expense_date: day(-ago), notes: null };
  });
  await add('expenses', [...food, ...extras].sort((a, b) => a.expense_date.localeCompare(b.expense_date)));
  await add('budgets', [
    ...[600, 500, 450, 400].map((amount, back) => ({ amount, period_type: 'monthly', period_start: monthStart(back) })),
    ...[120, 120, 100, 100].map((amount, back) => ({ amount, period_type: 'weekly', period_start: monday(back) })),
  ]);
  const plan = (name, amount, category, billing_frequency, next, notes = null, other = {}) => ({
    name, amount, category, billing_frequency, next_billing_date: day(next), reminder_days_before: 3, notifications_enabled: true, is_active: true, notes, ...other,
  });
  await add('subscriptions', [
    plan('Spotify', 8.9, 'personal', 'monthly', 3, 'Student plan'), plan('Google One', 8.49, 'academic_materials', 'monthly', 9),
    plan('Netflix', 18.9, 'personal', 'monthly', 15), plan('Canva', 39.9, 'academic_materials', 'monthly', 21), plan('Gym membership', 180, 'personal', 'quarterly', 40),
    // Every state: overdue, today, tomorrow, weekly, yearly, reminders off, paused
    plan('Phone plan', 35, 'personal', 'monthly', -2, 'Pay at the campus shop'), plan('iCloud+', 3.9, 'personal', 'monthly', 0), plan('Laundry pass', 12, 'personal', 'weekly', 1),
    plan('Microsoft 365', 159, 'academic_materials', 'yearly', 74, null, { reminder_days_before: 30 }), plan('YouTube Premium', 20.9, 'personal', 'monthly', 12, null, { notifications_enabled: false }),
    plan('Parking pass', 15, 'transport', 'monthly', 5, 'Paused until next semester', { is_active: false }),
  ]);

  // Shared bills: people are [name, share, days since they paid or null]; the first is always you
  const bills = [
    ['Steamboat dinner', 'food', -2, [['You', 28, -2], ['Ali', 28, -1], ['Aina', 28, null], ['Wei Jie', 28, null]]],
    ['Grab to the mall', 'transport', -6, [['You', 8, -6], ['Ali', 8, null], ['Priya', 8, -4]]],
    ['Project poster printing', 'academic_materials', -10, [['You', 15, -10], ['Aina', 15, -9], ['Wei Jie', 15, -8]]],
    // Nobody has paid, a big group with uneven shares, just two people, one sen left over, and older settled bills
    ['Airbnb in Cherating', 'personal', -1, [['You', 62.5, -1], ['Ali', 62.5, null], ['Aina', 62.5, null], ['Priya', 62.5, null]]],
    ['Class barbecue', 'food', -14, [['You', 22, -14], ['Ali', 18.5, -13], ['Aina', 15, -12], ['Wei Jie', 25.9, null], ['Priya', 15, -10], ['Hafiz', 18.5, null], ['Mei Ling', 12, -14], ['Nur Aisyah binti Abdul Rahman', 15, null]]],
    ['Teh tarik', 'food', 0, [['You', 2.5, 0], ['Hafiz', 2.5, null]]],
    ['Pizza night', 'food', -20, [['You', 16.64, -20], ['Ali', 16.63, -19], ['Mei Ling', 16.63, null]]],
    ['Petrol for the trip', 'transport', -33, [['You', 20, -33], ['Ali', 20, -32], ['Priya', 20, -30]]], ['Group textbook', 'academic_materials', -58, [['You', 24, -58], ['Wei Jie', 24, -55]]],
  ];
  const savedBills = await add('split_bills', bills.map(([title, category, ago, people]) => ({
    title, category, bill_date: day(ago), total_amount: Number(people.reduce((sum, [, share]) => sum + share, 0).toFixed(2)), notes: null,
  })));
  const people = await db.from('split_bill_participants').insert(savedBills.flatMap((bill, index) => bills[index][3].map(([participant_name, share_amount, paid], place) => ({
    split_bill_id: bill.id, participant_name, share_amount, is_self: place === 0, is_settled: paid !== null, settled_at: paid === null ? null : at(paid, '00:05'),
  }))));
  if (people.error) throw new Error(`split_bill_participants: ${people.error.message}`);

  // Journal pages, built with the app's own page rules
  const page = (ago, time, title, category, text, stickers, categoryLabel = '') => toRow({
    entryAt: new Date(at(ago, time)), title, category, categoryLabel,
    layout: stickers.reduce((layout, sticker, index) => addSticker(layout, sticker, `sticker-${index + 1}`), addTextBox(emptyLayout(), text, 'text-1')),
  });
  await add('journal_entries', [
    page(-14, '21:30', 'A slow start', 'study', 'Started the web project today. The login page took longer than I thought, but it works.', ['pencil', 'star']),
    page(-10, '22:00', 'Dinner with friends', 'family_friends', 'Ali made everyone laugh until we cried. I needed that.', ['teh-tarik', 'love']),
    page(-6, '20:45', 'Evening walk', 'health', 'Walked around the lake after class. My head feels clearer.', ['sunflower']),
    page(-3, '22:15', 'Called home', 'gratitude', 'Mum sent a photo of the cat. Thankful for small things like this.', ['poof-happy', 'moon']),
    page(-1, '21:50', 'Almost there', 'study', 'The report is nearly done. One more push, then rest.', ['nasi-lemak', 'rainbow']),
    page(-8, '23:10', '', 'personal', 'Too tired to write much. Quiz done.', []),
    page(-17, '21:00', 'Rainy Saturday', 'other', 'Stayed in and listened to the rain. No plans, no guilt.', ['moon', 'love', 'star'], 'Slow days'),
    page(-22, '20:30', 'Gantt chart day', 'study', 'Everyone finally agreed on the dates. The risk table looks good too.', ['pencil']),
    page(-26, '19:00', 'The presentation', 'study', Array(6).fill('My hands were shaking at first, but then I looked at Aina and she nodded. After the second slide it felt like talking to friends. The lecturer asked about our user interviews and I knew the answer.').join('\n\n'), ['star', 'poof-happy', 'rainbow', 'love', 'sunflower']),
    page(-35, '22:30', 'After the midterm', 'personal', 'It was hard. I did what I could. Sleeping early tonight.', ['moon']),
    page(-44, '21:15', 'Badminton again', 'health', 'Lost every game and laughed the whole time.', ['star']),
    page(-52, '20:00', 'Home for the weekend', 'family_friends', 'Dad cooked. I ate far too much nasi lemak.', ['nasi-lemak', 'love']),
    page(-61, '22:00', 'Three good things', 'gratitude', 'A free seat on the bus, a kind message, and a cold drink.', ['teh-tarik', 'sunflower', 'rainbow']),
    page(-78, '21:45', 'New semester', 'study', 'New subjects, new notebook. Let us see how this goes.', ['pencil', 'star']),
  ]);

  // Moods: today's through the app; earlier ones need the owner to run the SQL file
  await add('mood_entries', [{ mood_level: 4, stress_level: 3, note: 'Busy, but the report is nearly done.' }]);
  const recent = [
    [-13, 3, 4, 'Long day of coding.'], [-12, 3, 3, null], [-11, 4, 3, null], [-10, 5, 2, 'Dinner with friends.'], [-9, 3, 4, 'Quiz tomorrow.'], [-8, 4, 3, null], [-7, 4, 2, null],
    [-6, 4, 2, 'Nice walk by the lake.'], [-5, 2, 4, 'Did not sleep well.'], [-4, 3, 3, null], [-3, 5, 2, 'Called home.'], [-2, 4, 3, null], [-1, 4, 3, 'Good progress on the report.'],
  ];
  // Earlier weeks: some days skipped, a hard patch around the midterm, and a few days with two check-ins
  const older = Array.from({ length: 62 }, (_, index) => index - 75).filter((ago) => ago % 5 !== 0 && ago % 7 !== 0).map((ago) => {
    const midterm = ago >= -39 && ago <= -34;
    return [ago, midterm ? 2 : 3 + (Math.abs(ago * 7) % 3), midterm ? 5 : 1 + (Math.abs(ago * 5) % 4), midterm && ago === -36 ? 'Midterm day.' : null];
  });
  const mornings = [[-3, 3, 4, 'Rough start to the day.'], [-9, 2, 5, 'Woke up worried.'], [-26, 2, 5, 'Presentation nerves.']];
  const moods = [...older.map((row) => [row, '21:15']), ...recent.map((row) => [row, '21:15']), ...mornings.map((row) => [row, '08:10'])]
    .map(([[ago, ...rest], time]) => [randomUUID(), at(ago, time), ...rest]);
  record.mood_entries.push(...moods.map(([id]) => id));
  saveRecord(record);
  writeFileSync(moodFile, `-- Sample mood check-ins for the test account only. The owner runs this once in the Supabase SQL Editor.\ninsert into public.mood_entries (id, user_id, recorded_at, mood_level, stress_level, note) values\n${
    moods.map(([id, when, mood, stress, note]) => `  ('${id}', '${user_id}', '${when}', ${mood}, ${stress}, ${note ? `'${note}'` : 'null'})`).join(',\n')}\non conflict (id) do nothing;\n`);
}

// ---- Situations -------------------------------------------------------------------------------------------------

const same = (a, b) => a === b || (a !== null && b !== null && Number(a) === Number(b)) || (typeof a === 'string' && typeof b === 'string' && a.includes('T') && Date.parse(a) === Date.parse(b));

/** Puts back every changed value (unless it was edited in the app since) and removes the situation's rows. */
async function endScene() {
  const record = readRecord();
  if (!record.scene) return;
  for (const { table, id, before, after } of record.scene.changes) {
    const now = await db.from(table).select(Object.keys(before).join(',')).eq('id', id).eq('user_id', user_id).maybeSingle();
    if (now.error) throw new Error(`${table}: ${now.error.message}`);
    if (!now.data || !Object.keys(after).every((key) => same(now.data[key], after[key]))) continue;
    const { error } = await db.from(table).update(before).eq('id', id).eq('user_id', user_id);
    if (error) throw new Error(`${table}: ${error.message}`);
  }
  await removeRows(record.scene.added);
  console.log(`Situation "${record.scene.name}" ended.`);
  delete record.scene;
  saveRecord(record);
}

async function startScene(name) {
  if (!existsSync(recordFile)) throw new Error('Run "seed" first.');
  await recoverPending(readRecord());
  await endScene();
  if (name === 'off') return;
  const record = readRecord();
  const scene = record.scene = { name, added: {}, changes: [] };
  const add = (table, rows) => addRows(record, scene.added, table, rows);
  const read = async (query) => { const { data, error } = await query; if (error) throw new Error(error.message); return data; };
  // The old value is recorded before the change is sent, so an interrupted run can still be undone.
  const change = async (table, row, after) => {
    scene.changes.push({ table, id: row.id, before: Object.fromEntries(Object.keys(after).map((key) => [key, row[key]])), after });
    saveRecord(record);
    await read(db.from(table).update(after).eq('id', row.id).eq('user_id', user_id).select('id'));
  };
  const task = (title, deadline, reminder_offset_minutes, priority = 'medium') => ({ title, subject: 'Sample situation', description: null, deadline, priority, reminder_offset_minutes });
  const inMinutes = (minutes) => new Date(Date.now() + minutes * 60e3).toISOString();
  const plan = (planName, next, reminder_days_before) => ({
    name: planName, amount: 9.9, category: 'personal', billing_frequency: 'monthly', next_billing_date: day(next), reminder_days_before, notifications_enabled: true, is_active: true, notes: null,
  });

  /** Moves open tasks (every one on this account) out of the coming week, so study alerts go quiet. */
  const quietTasks = async () => {
    const open = await read(db.from('tasks').select('id,deadline').eq('user_id', user_id).neq('status', 'completed').lt('deadline', at(9, '00:00')));
    for (const [index, row] of open.entries()) await change('tasks', row, { deadline: at(12 + index, '17:00') });
  };
  const quietPlans = async () => {
    const soon = await read(db.from('subscriptions').select('id,next_billing_date').eq('user_id', user_id).eq('is_active', true).lte('next_billing_date', day(8)));
    for (const [index, row] of soon.entries()) await change('subscriptions', row, { next_billing_date: day(20 + index) });
  };
  /** Sets this month's and this week's budget so that spending is `percent` of it. */
  const budgetsAt = async (percent) => {
    let expenses = await read(db.from('expenses').select('amount,expense_date').eq('user_id', user_id).gte('expense_date', [monthStart(0), monday()].sort()[0]).lte('expense_date', day(0)));
    const spent = (start) => expenses.filter((row) => row.expense_date >= start).reduce((sum, row) => sum + Number(row.amount), 0);
    if (Math.min(spent(monthStart(0)), spent(monday())) < 30) {
      expenses = [...expenses, ...await add('expenses', [{ title: 'Groceries', amount: 45, category: 'food', expense_date: day(0), notes: null }])];
    }
    for (const [period_type, period_start] of [['monthly', monthStart(0)], ['weekly', monday()]]) {
      const amount = Math.round((spent(period_start) * 100) / percent);
      const [row] = await read(db.from('budgets').select('id,amount').match({ user_id, period_type, period_start }));
      if (row) await change('budgets', row, { amount });
      else await add('budgets', [{ amount, period_type, period_start }]);
    }
  };
  const busyTasks = () => add('tasks', [
    task('Submit the lab report', at(0, '23:59'), 0, 'high'), task('Group meeting notes', at(1, '12:00'), 60), task('Quiz 3', at(1, '15:00'), 60, 'high'),
    task('Peer review form', at(2, '17:00'), null, 'low'), task('Late assignment', at(-3, '17:00'), 60, 'high'), task('Return library books', at(-2, '12:00'), null),
  ]);

  if (name === 'reminders') {
    const [cancelled] = (await add('tasks', [
      task('Finished task: should stay silent', inMinutes(5), 0),
      task('Alert 1: at the deadline', inMinutes(4), 0), task('Alert 2: one hour before', inMinutes(67), 60),
      task('Alert 3: one day before', inMinutes(1440 + 10), 1440), task('No reminder: should stay silent', inMinutes(6), null),
    ]));
    await read(db.from('tasks').update({ status: 'completed', completed_at: new Date().toISOString() }).eq('id', cancelled.id).eq('user_id', user_id).select('id'));
    const next = Date.now() < Date.parse(at(0, '08:55')) ? 0 : 1; // subscription alerts always come at 9:00 in the morning
    await add('subscriptions', [plan('Renews that day', next, 0), plan('Renews three days later', next + 3, 3)]);
    const clock = (minutes) => new Date(Date.now() + minutes * 60e3).toTimeString().slice(0, 5);
    console.log(`Open Unifyd on the phone now, then lock it. Alerts at about ${clock(4)}, ${clock(7)} and ${clock(10)}; subscription alerts at 09:00 ${next ? 'tomorrow' : 'today'}.`);
  } else if (name === 'busy') {
    await busyTasks();
    await add('subscriptions', [plan('Overdue plan', -4, 3), plan('Plan due today', 0, 3)]);
    await budgetsAt(115);
  } else if (name === 'budget-near' || name === 'budget-over') {
    await quietTasks();
    await budgetsAt(name === 'budget-near' ? 88 : 112);
  } else if (name === 'stress') {
    await busyTasks();
    const week = await read(db.from('mood_entries').select('id,mood_level,stress_level,recorded_at').eq('user_id', user_id).gte('recorded_at', at(-6, '00:00')));
    for (const row of week) await change('mood_entries', row, { mood_level: 2, stress_level: 5 });
    await add('mood_entries', [{ mood_level: 2, stress_level: 5, note: 'Too much at once.' }, { mood_level: 2, stress_level: 5, note: null }]);
    if (new Set(week.map((row) => dayKey(new Date(row.recorded_at)))).size < 3) console.log('The low-mood message needs check-ins on three days: run the past-moods SQL file once, then choose this situation again.');
  } else if (name.startsWith('mood-')) {
    // The week averages to this mood (1 Very low to 5 Very good) with a little day-to-day variety; stress runs the other way.
    const level = Number(name.at(-1));
    const week = await read(db.from('mood_entries').select('id,mood_level,stress_level').eq('user_id', user_id).gte('recorded_at', at(-6, '00:00')).order('recorded_at'));
    if (!week.length) throw new Error('No check-ins this week. Check in once in the app first.');
    for (const [index, row] of week.entries()) {
      const vary = index % 4 !== 2 ? 0 : level === 1 ? 1 : level === 5 || index % 8 === 6 ? -1 : 1;
      await change('mood_entries', row, { mood_level: level + vary, stress_level: 6 - level - vary });
    }
  } else if (name === 'streak') {
    const stamps = await Promise.all([
      read(db.from('expenses').select('at:created_at').eq('user_id', user_id)), read(db.from('mood_entries').select('at:recorded_at').eq('user_id', user_id)),
      read(db.from('tasks').select('at:completed_at').eq('user_id', user_id).not('completed_at', 'is', null)), read(db.from('focus_sessions').select('at:ended_at').eq('user_id', user_id).eq('status', 'completed')),
    ]);
    const active = activeDays(stamps.flat().map((row) => row.at));
    const goal = STREAK_MILESTONES.find((days) => !active.has(day(-days)));
    if (!goal) throw new Error('No milestone fits the current activity.');
    const missing = Array.from({ length: goal - 1 }, (_, index) => -1 - index).filter((ago) => !active.has(day(ago)));
    if (missing.length) await add('focus_sessions', missing.map((ago) => ({
      id: randomUUID(), semester_course_id: null, subject_label: null, task_id: null, task_title: null, preset: 'quick', planned_focus_seconds: 900, focus_seconds: 900,
      round_number: 1, started_at: at(ago, '19:00'), ended_at: at(ago, '19:15'), status: 'completed',
    })));
    console.log(active.has(day(0)) ? `The streak is ${goal} days today: open Home.` : `The streak is ${goal - 1} days: log an expense or check in to reach ${goal}.`);
  } else if (name === 'calm') {
    await quietTasks();
    await quietPlans();
    await budgetsAt(45);
  }
  console.log(`Situation "${name}" is on. Close and reopen the app to see it.`);
}

try { await (mode === 'seed' ? seed() : mode === 'clear' ? clear() : startScene(sceneName)); } finally { await db.auth.signOut({ scope: 'local' }); }
