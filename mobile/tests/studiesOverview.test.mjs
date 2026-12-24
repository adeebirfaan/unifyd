import assert from 'node:assert/strict';
import test from 'node:test';

import { academicFocus, completedTasks, dueDescriptor, filterTasks, taskBucket, taskGroups, taskSubjects, minutesUntilClass, priorityGroup, priorityTasks, taskUrgency, todaySchedule, weekFocusSubjects, weekTasks } from '../lib/studiesOverview.ts';

// Tests run with TZ=Asia/Kuala_Lumpur; "now" is Tue 13 Oct 2026, 10:00 local.
const now = new Date(2026, 9, 13, 10, 0);
const at = (day, hour = 9, minute = 0) => new Date(2026, 9, day, hour, minute).toISOString();
let seq = 0;
const task = (id, fields) => ({
  id, title: id, subject: 'S', description: null, deadline: at(20), priority: 'medium', status: 'pending', completed_at: null,
  created_at: new Date(2026, 9, 1, 0, seq++).toISOString(), ...fields,
});

test('priority order: overdue, due today, High, Medium, Low by nearest deadline, then undated; completed left out', () => {
  const tasks = [
    task('low-soon', { priority: 'low', deadline: at(14) }),
    task('done', { status: 'completed', completed_at: at(12), deadline: at(10) }),
    task('undated', { priority: 'high', deadline: '' }),
    task('high-later', { priority: 'high', deadline: at(25) }),
    task('today-low', { priority: 'low', deadline: at(13, 18) }),
    task('overdue-new', { priority: 'low', deadline: at(13, 8) }),
    task('medium', { priority: 'medium', deadline: at(15) }),
    task('high-sooner', { priority: 'high', deadline: at(21), status: 'ongoing' }),
    task('overdue-old', { priority: 'high', deadline: at(11) }),
    task('today-high', { priority: 'high', deadline: at(13, 12) }),
  ];
  assert.deepEqual(priorityTasks(tasks, now).map((item) => item.id),
    ['overdue-old', 'overdue-new', 'today-high', 'today-low', 'high-sooner', 'high-later', 'medium', 'low-soon', 'undated']);
});

test('ties use priority, then creation time, then ID, so the order is stable', () => {
  const same = at(22);
  const tasks = [
    task('b', { deadline: same, created_at: at(2) }),
    task('a', { deadline: same, created_at: at(2) }),
    task('older', { deadline: same, created_at: at(1) }),
  ];
  assert.deepEqual(priorityTasks(tasks, now).map((item) => item.id), ['older', 'a', 'b']);
  assert.deepEqual(priorityTasks([...tasks].reverse(), now).map((item) => item.id), ['older', 'a', 'b']);
  // Equal overdue deadlines: the higher priority first.
  const overdue = [task('low', { priority: 'low', deadline: at(12) }), task('high', { priority: 'high', deadline: at(12) })];
  assert.deepEqual(priorityTasks(overdue, now).map((item) => item.id), ['high', 'low']);
});

test('groups and urgency use local days; completed tasks never show urgency', () => {
  assert.equal(priorityGroup({ deadline: at(13, 23, 59), priority: 'low' }, now), 'today');
  assert.equal(priorityGroup({ deadline: at(14, 0, 0), priority: 'low' }, now), 'low');
  assert.equal(priorityGroup({ deadline: at(13, 9, 59), priority: 'low' }, now), 'overdue');
  assert.equal(priorityGroup({ deadline: 'not a date', priority: 'high' }, now), 'undated');
  assert.equal(taskUrgency({ deadline: at(13, 9), priority: 'low', status: 'pending' }, now), 'overdue');
  assert.equal(taskUrgency({ deadline: at(13, 9), priority: 'low', status: 'completed' }, now), null);
  assert.equal(taskUrgency({ deadline: at(16), priority: 'high', status: 'pending' }, now), null);
});

test('academic focus counts only real tasks', () => {
  const tasks = [
    task('o', { deadline: at(12) }), task('t', { deadline: at(13, 15) }), task('u1', { deadline: at(14) }), task('u2', { deadline: at(30) }),
    task('n', { deadline: '' }), task('c1', { status: 'completed', completed_at: at(12) }), task('c2', { status: 'completed', completed_at: at(11), deadline: at(5) }),
  ];
  assert.deepEqual(academicFocus(tasks, now), { overdue: 1, dueToday: 1, upcoming: 2, completed: 2, total: 7 });
  assert.deepEqual(academicFocus([], now), { overdue: 0, dueToday: 0, upcoming: 0, completed: 0, total: 0 });
  assert.deepEqual(completedTasks(tasks).map((item) => item.id), ['c1', 'c2']);
});

test('minutes until class only for a later class today', () => {
  assert.equal(minutesUntilClass(10 * 60 + 45, 0, now), 45);
  assert.equal(minutesUntilClass(10 * 60, 0, now), null);
  assert.equal(minutesUntilClass(8 * 60, 1, now), null);
});

test('week tasks: urgent counts, the next 7 days, and this week\'s tasks done', () => {
  // now = Tue 13 Oct 2026 10:00; the week runs Mon 12 – Sun 18 Oct.
  const tasks = [
    task('late', { deadline: at(12, 8) }),
    task('today', { deadline: at(13, 17) }),
    task('soon', { deadline: at(16) }),
    task('day7', { deadline: at(20, 23) }),
    task('day8', { deadline: at(21, 9) }),
    task('done-week', { status: 'completed', completed_at: at(13), deadline: at(14) }),
    task('undated', { deadline: '' }),
  ];
  assert.deepEqual(weekTasks(tasks, now), { overdue: 1, dueToday: 1, nextSevenDays: 2, weekDue: 4, weekDone: 1 });
});

test('due descriptor in local calendar days', () => {
  assert.deepEqual(dueDescriptor({ deadline: at(11, 9) }, now), { kind: 'overdue', days: 2 });
  assert.deepEqual(dueDescriptor({ deadline: at(13, 8) }, now), { kind: 'overdue', days: 0 });
  assert.deepEqual(dueDescriptor({ deadline: at(13, 18) }, now), { kind: 'today' });
  assert.deepEqual(dueDescriptor({ deadline: at(14, 8) }, now), { kind: 'tomorrow' });
  assert.deepEqual(dueDescriptor({ deadline: at(17, 8) }, now), { kind: 'later', days: 4 });
  assert.deepEqual(dueDescriptor({ deadline: '' }, now), { kind: 'none' });
});

test('today\'s schedule marks done, now, next and later', () => {
  const entry = (id, day, start, end) => ({ id, day_of_week: day, start_time: start, end_time: end, course_name: id });
  // Tuesday = 2; now is 10:00.
  const schedule = todaySchedule([entry('c', 2, '14:00:00', '16:00:00'), entry('a', 2, '08:00:00', '09:00:00'), entry('b', 2, '09:30:00', '11:00:00'),
    entry('d', 2, '16:00:00', '17:00:00'), entry('mon', 1, '10:00:00', '12:00:00')], now);
  assert.deepEqual(schedule.map((item) => [item.entry.id, item.state]), [['a', 'done'], ['b', 'now'], ['c', 'next'], ['d', 'later']]);
});

test('focus by subject this week only, most time first', () => {
  const record = (subjectLabel, focusSeconds, day) => ({ id: `${subjectLabel}${day}`, subjectLabel, taskTitle: null, focusSeconds, plannedSeconds: 1500, status: 'completed', startedAt: at(day, 9), endedAt: at(day, 9, 30), source: 'synced' });
  const rows = [record('Maths', 600, 12), record(null, 1200, 13), record('Maths', 900, 13), record('Old', 9000, 11)];
  assert.deepEqual(weekFocusSubjects(rows, now), [{ label: 'Maths', seconds: 1500 }, { label: null, seconds: 1200 }]);
});

test('all tasks filters: due and subject combine, subjects any status, search on every word', () => {
  const tasks = [
    task('late', { deadline: at(12, 8), subject: 'Maths' }),
    task('today', { deadline: at(13, 17), subject: 'Physics', description: 'Lab réport' }),
    task('soon', { deadline: at(16), subject: 'Maths' }),
    task('far', { deadline: at(25), subject: ' Maths ' }),
    task('done', { status: 'completed', completed_at: at(12), deadline: at(13, 18), subject: 'Physics' }),
  ];
  const ids = (filter, query = '') => filterTasks(tasks, filter, query, now).map((item) => item.id);
  assert.deepEqual(ids({ due: 'overdue', subject: null }), ['late']);
  assert.deepEqual(ids({ due: 'today', subject: null }), ['today']);
  assert.deepEqual(ids({ due: 'week', subject: null }), ['soon']);
  assert.deepEqual(ids({ due: null, subject: 'Maths' }), ['late', 'soon', 'far']);
  assert.deepEqual(ids({ due: null, subject: 'Physics' }), ['today', 'done']);
  assert.deepEqual(ids({ due: null, subject: null }, 'LAB report'), ['today']);
  assert.deepEqual(ids({ due: null, subject: null }, 'maths soon'), ['soon']);
  assert.deepEqual(ids({ due: 'later', subject: 'Maths' }), ['far']);
  assert.deepEqual(ids({ due: 'done', subject: 'Maths' }), []);
  assert.deepEqual(ids({ due: 'week', subject: 'Maths' }, 'far'), []);
  assert.deepEqual(taskSubjects(tasks), ['Maths', 'Physics']);
});

test('all tasks groups: by due time, empty ones left out, Later and Completed folded unless nothing is more urgent', () => {
  // now is 13 Oct: the 7th day from today is 20 Oct (last minute still "week"), and 21 Oct is "later".
  assert.equal(taskBucket(task('a', { deadline: at(20, 23, 59) }), now), 'week');
  assert.equal(taskBucket(task('b', { deadline: at(21, 0, 0) }), now), 'later');
  assert.equal(taskBucket(task('c', { deadline: '' }), now), 'later');
  assert.equal(taskBucket(task('d', { deadline: at(1), status: 'completed' }), now), 'done');
  const later = task('later', { deadline: at(25) });
  const done = task('done', { status: 'completed', completed_at: at(12) });
  const view = (tasks) => taskGroups(tasks, now).map((group) => [group.key, group.tasks.map((item) => item.id), group.defaultOpen]);
  assert.deepEqual(view([done, later, task('soon', { deadline: at(16) }), task('today', { deadline: at(13, 17) }), task('late', { deadline: at(12) })]),
    [['overdue', ['late'], true], ['today', ['today'], true], ['week', ['soon'], true], ['later', ['later'], false], ['done', ['done'], false]]);
  assert.deepEqual(view([done, later]), [['later', ['later'], true], ['done', ['done'], false]]);
  assert.deepEqual(view([done]), [['done', ['done'], true]]);
  assert.deepEqual(view([]), []);
});
