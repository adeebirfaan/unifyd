import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/AppText';

import { PrimaryButton } from '@/components/auth/PrimaryButton';
import { SelectionField } from '@/components/profile/SelectionField';
import { ExpenseDatePicker } from '@/components/wallet/ExpenseDatePicker';
import { ExpenseTextField } from '@/components/wallet/ExpenseTextField';
import { colors, priorityPalette, radius, spacing, typography } from '@/constants/theme';
import { isReminderOffset } from '@/lib/reminderMath';
import { loadStudentCourses, readSemesterChoice, taskSubject } from '@/lib/semesterCourses';
import type { StudentSemesterCourse } from '@/lib/semesterCourses';
import type { ReminderOffset } from '@/lib/reminderMath';
import { deadlineIso, localDeadlineParts, priorities, statuses } from '@/lib/tasks';
import type { TaskPriority, TaskRecord, TaskStatus } from '@/lib/tasks';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useAuth } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/LanguageProvider';

export type TaskInput = {
  title: string;
  subject: string;
  description: string | null;
  deadline: string;
  priority: TaskPriority;
  status: TaskStatus;
  reminderOffsetMinutes: ReminderOffset;
};

type FieldErrors = Partial<Record<'title' | 'subject' | 'deadline' | 'priority' | 'status', string>>;
const hourOptions = Array.from({ length: 24 }, (_, i) => ({ id: String(i).padStart(2, '0'), label: String(i).padStart(2, '0') }));
const minuteOptions = Array.from({ length: 60 }, (_, i) => ({ id: String(i).padStart(2, '0'), label: String(i).padStart(2, '0') }));

/**
 * Add / Edit task (refined 2026-12-06, owner request: shorter, fewer words, like Add expense): a big title, the subject
 * with one-tap chips from My semester, the deadline as date and time chips, priority as three tiles, the reminder as
 * chips, the status only when editing, and the note behind "Add a note". Fields, validation and saving are unchanged.
 */
export function TaskForm({ initial, onSave, editing = false }: { initial?: TaskRecord; onSave: (input: TaskInput) => Promise<boolean>; editing?: boolean }) {
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const { session } = useAuth();
  const [semesterSubjects, setSemesterSubjects] = useState<StudentSemesterCourse[]>([]);
  const [semesterChosen, setSemesterChosen] = useState(false);
  const [semesterLoadError, setSemesterLoadError] = useState(false);
  const [defaults] = useState(() => localDeadlineParts(initial?.deadline ?? new Date(Date.now() + 3600000).toISOString()));
  const [title, setTitle] = useState(initial?.title ?? '');
  const [subject, setSubject] = useState(initial?.subject ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [date, setDate] = useState(defaults.date);
  const [hour, setHour] = useState(defaults.hour);
  const [minute, setMinute] = useState(defaults.minute);
  const [priority, setPriority] = useState<TaskPriority>(initial?.priority ?? 'medium');
  const [status, setStatus] = useState<TaskStatus>(initial?.status ?? 'pending');
  const [reminderOffsetMinutes, setReminderOffsetMinutes] = useState<ReminderOffset>(
    isReminderOffset(initial?.reminder_offset_minutes) ? initial.reminder_offset_minutes : null,
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [timeOpen, setTimeOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(!!initial?.description?.trim());

  useEffect(() => {
    const userId = session?.user.id;
    if (!userId) return;
    let active = true;
    void readSemesterChoice(userId).then(async (choice) => {
      if (!choice) return null;
      return loadStudentCourses(userId, choice);
    }).then((rows) => { if (active) { setSemesterSubjects(rows ?? []); setSemesterChosen(rows !== null); } })
      .catch(() => { if (active) setSemesterLoadError(true); });
    return () => { active = false; };
  }, [session?.user.id]);

  async function submit() {
    if (saving) return;
    const next: FieldErrors = {};
    const cleanedTitle = title.trim();
    const cleanedSubject = subject.trim();
    const iso = deadlineIso(date, hour, minute);
    if (!cleanedTitle) next.title = t('task.titleRequired');
    if (!cleanedSubject) next.subject = t('task.subjectRequired');
    if (!iso) next.deadline = t('task.deadlineRequired');
    if (!priorities.includes(priority)) next.priority = t('task.priorityRequired');
    if (!statuses.includes(status)) next.status = t('task.statusRequired');
    setErrors(next);
    setSaveError(false);
    if (Object.keys(next).length || !iso) return;
    setSaving(true);
    try {
      const ok = await onSave({ title: cleanedTitle, subject: cleanedSubject, description: description.trim() || null, deadline: iso, priority, status, reminderOffsetMinutes });
      if (!ok) setSaveError(true);
    } catch {
      setSaveError(true);
    } finally {
      setSaving(false);
    }
  }

  type IconName = ComponentProps<typeof Ionicons>['name'];
  const section = (label: string, children: ReactNode, role?: 'radiogroup') => <View style={styles.section} role={role} accessibilityLabel={role ? label : undefined}>
    <Text style={[styles.sectionLabel, { color: tokens.cardMutedText }]}>{label}</Text>{children}
  </View>;
  // A selectable pill (radio); selected = filled brand blue with white text.
  const pill = (key: string, label: string, selected: boolean, onPress: () => void, icon?: IconName, a11y?: string) => <Pressable key={key} accessibilityRole="radio" aria-checked={selected}
    accessibilityState={{ selected }} accessibilityLabel={a11y ?? label} onPress={onPress}
    style={({ pressed }) => [styles.pill, { backgroundColor: selected ? tokens.brandBlue : tokens.cardElevated, borderColor: selected ? tokens.brandBlue : tokens.border }, pressed && styles.pressed]}>
    {icon && <Ionicons name={icon} size={15} color={selected ? colors.white : tokens.brandCyan} />}
    <Text numberOfLines={1} style={[styles.pillText, { color: selected ? colors.white : tokens.cardText }]}>{label}</Text>
  </Pressable>;
  const priorityColour = (id: TaskPriority) => priorityPalette[id];
  const reminders: { id: string; label: string }[] = [
    { id: 'none', label: t('task.reminderNone') }, { id: '0', label: t('task.reminderAtDeadline') },
    { id: '60', label: t('task.reminderHour') }, { id: '1440', label: t('task.reminderDay') },
  ];
  const reminderId = reminderOffsetMinutes === null ? 'none' : String(reminderOffsetMinutes);

  return <View style={[styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
    {/* 1. Title: big, no label on screen (it is the accessible name). */}
    <View>
      <TextInput value={title} onChangeText={(value) => { setTitle(value); if (errors.title) setErrors((current) => ({ ...current, title: undefined })); }}
        placeholder={t('task.titlePlaceholder')} placeholderTextColor={tokens.cardMutedText} accessibilityLabel={t('task.title')} maxLength={200} multiline
        selectionColor={tokens.brandCyan} style={[styles.titleInput, { color: tokens.cardText, borderBottomColor: errors.title ? tokens.cardErrorText : tokens.border }]} />
      {errors.title ? <Text style={[styles.error, { color: tokens.cardErrorText }]} accessibilityRole="alert">{errors.title}</Text> : null}
    </View>

    {/* 2. Subject: typed, or one tap on a My semester subject. */}
    <View style={styles.section}>
      <ExpenseTextField label={t('task.subject')} value={subject} onChangeText={setSubject} placeholder={t('task.subjectPlaceholder')} error={errors.subject} maxLength={200} />
      {semesterSubjects.length > 0 && <>
        <Text style={[styles.sectionLabel, { color: tokens.cardMutedText }]}>{t('task.semesterSubjects')}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.pills}>
          {semesterSubjects.map((course) => {
            const value = taskSubject(course);
            const selected = subject.trim() === value;
            return <Pressable key={course.id} accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={t('task.useSubject', { subject: value })}
              onPress={() => { setSubject(value); setErrors((current) => ({ ...current, subject: undefined })); }}
              style={({ pressed }) => [styles.pill, styles.subjectPill, { backgroundColor: selected ? tokens.brandBlue : tokens.cardElevated, borderColor: selected ? tokens.brandBlue : tokens.border }, pressed && styles.pressed]}>
              <Text numberOfLines={1} style={[styles.pillText, { color: selected ? colors.white : tokens.cardText }]}>{course.course_code ?? course.course_name}</Text>
            </Pressable>;
          })}
        </ScrollView>
      </>}
      {semesterChosen && !semesterSubjects.length && <Text style={[styles.hint, { color: tokens.cardMutedText }]}>{t('task.semesterEmpty')}</Text>}
      {semesterLoadError && <Text style={[styles.hint, { color: tokens.cardMutedText }]}>{t('task.semesterLoadError')}</Text>}
    </View>

    {/* 3. Deadline: a date chip and a time chip; the time chip opens the hour and minute fields. */}
    {section(t('task.dueLabel'), <>
      <View style={styles.pills}>
        <ExpenseDatePicker variant="chip" value={date} onChange={setDate} error={errors.deadline} label={t('task.deadline')} pickerTitle={t('task.chooseDeadline')} />
        <Pressable testID="task-time-chip" accessibilityRole="button" accessibilityState={{ expanded: timeOpen }} accessibilityLabel={`${t('task.time')}: ${hour}:${minute}`} onPress={() => setTimeOpen((open) => !open)}
          style={({ pressed }) => [styles.pill, { backgroundColor: tokens.cardElevated, borderColor: timeOpen ? tokens.brandCyan : tokens.border }, pressed && styles.pressed]}>
          <Ionicons name="time-outline" size={16} color={tokens.brandCyan} />
          <Text style={[styles.pillText, { color: tokens.cardText }]}>{`${hour}:${minute}`}</Text>
        </Pressable>
      </View>
      {timeOpen && <View style={styles.timeRow}>
        <View style={styles.timeField}><SelectionField label={t('task.hour')} value={hour} placeholder="--" options={hourOptions} onSelect={setHour} labelOnCard /></View>
        <View style={styles.timeField}><SelectionField label={t('task.minute')} value={minute} placeholder="--" options={minuteOptions} onSelect={setMinute} labelOnCard /></View>
      </View>}
    </>)}

    {/* 4. Priority: three tiles with a coloured flag (the word carries the meaning). */}
    {section(t('task.priority'), <View style={styles.tiles}>
      {priorities.map((id) => {
        const selected = priority === id;
        return <Pressable key={id} accessibilityRole="radio" aria-checked={selected} accessibilityState={{ selected }} accessibilityLabel={t(`task.${id}`)} onPress={() => setPriority(id)}
          style={({ pressed }) => [styles.tile, { backgroundColor: selected ? tokens.cardElevated : tokens.cardBackground, borderColor: selected ? tokens.brandCyan : tokens.border }, pressed && styles.pressed]}>
          <Ionicons name={selected ? 'flag' : 'flag-outline'} size={18} color={priorityColour(id)} />
          <Text style={[styles.tileText, { color: tokens.cardText, fontWeight: selected ? '700' : '500' }]}>{t(`task.${id}`)}</Text>
        </Pressable>;
      })}
    </View>, 'radiogroup')}
    {errors.priority ? <Text style={[styles.error, { color: tokens.cardErrorText }]}>{errors.priority}</Text> : null}

    {/* 5. Reminder as chips; the note about where reminders run stays short and below. */}
    {section(t('task.reminder'), <>
      <View style={[styles.pills, styles.wrap]}>{reminders.map((option) => pill(option.id, option.label, reminderId === option.id,
        () => setReminderOffsetMinutes(option.id === 'none' ? null : Number(option.id) as ReminderOffset), option.id === 'none' ? undefined : 'notifications-outline'))}</View>
      <Text style={[styles.hint, { color: tokens.cardMutedText }]}>{t('task.reminderHint')}</Text>
    </>, 'radiogroup')}

    {/* 6. Status only when editing: a new task always starts as Pending. */}
    {editing && section(t('task.status'), <View style={[styles.pills, styles.wrap]}>
      {statuses.map((id) => pill(id, t(`task.${id}`), status === id, () => setStatus(id)))}
    </View>, 'radiogroup')}
    {errors.status ? <Text style={[styles.error, { color: tokens.cardErrorText }]}>{errors.status}</Text> : null}

    {/* 7. The note, opened on request. */}
    {noteOpen ? <ExpenseTextField label={t('task.description')} value={description} onChangeText={setDescription} placeholder={t('task.descriptionPlaceholder')} multiline maxLength={2000} />
      : <Pressable testID="task-add-note" accessibilityRole="button" accessibilityLabel={t('task.addNote')} onPress={() => setNoteOpen(true)}
        style={({ pressed }) => [styles.pill, styles.noteChip, { backgroundColor: tokens.cardElevated, borderColor: tokens.border }, pressed && styles.pressed]}>
        <Ionicons name="add" size={16} color={tokens.brandCyan} /><Text style={[styles.pillText, { color: tokens.cardText }]}>{t('task.addNote')}</Text>
      </Pressable>}

    {saveError && <Text style={[styles.error, { color: tokens.cardErrorText }]} accessibilityRole="alert">{t('task.saveError')}</Text>}
    <PrimaryButton onPress={() => { void submit(); }} loading={saving}>{saving ? t('task.saving') : editing ? t('task.saveChanges') : t('task.save')}</PrimaryButton>
  </View>;
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.radiusLg, borderWidth: 1, padding: spacing.space5, gap: spacing.space5 },
  titleInput: { fontSize: 22, fontWeight: '600', lineHeight: 29, minHeight: 48, paddingVertical: spacing.space2, borderBottomWidth: 1 },
  section: { gap: spacing.space2 },
  sectionLabel: { ...typography.label, fontWeight: '600' },
  pills: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2 }, wrap: { flexWrap: 'wrap' },
  pill: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: spacing.space1, borderWidth: 1, borderRadius: radius.radiusFull, paddingHorizontal: spacing.space3 },
  subjectPill: { maxWidth: 200 }, noteChip: { alignSelf: 'flex-start', minHeight: 44 },
  pillText: { ...typography.label, fontWeight: '600', flexShrink: 1 },
  tiles: { flexDirection: 'row', gap: spacing.space2 },
  tile: { flex: 1, minHeight: 56, borderWidth: 1.5, borderRadius: radius.radiusMd, alignItems: 'center', justifyContent: 'center', gap: 2 },
  tileText: { ...typography.label },
  timeRow: { flexDirection: 'row', gap: spacing.space3 }, timeField: { flex: 1 },
  pressed: { opacity: 0.75 },
  error: { ...typography.label }, hint: { ...typography.label, lineHeight: 18 },
});
