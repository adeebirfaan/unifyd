import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/AppText';

import { FormField } from '@/components/auth/FormField';
import { SelectionField } from '@/components/profile/SelectionField';
import { UMPSA_FACULTIES, UMPSA_NAME, facultyForLabel, programmeForLabel } from '@/constants/umpsa-academic-catalog';
import { OTHER_UNIVERSITY_ID, UMPSA_ID, UNIVERSITIES, universityForName, universityLabel } from '@/constants/universities';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';
import type { TranslationKey } from '@/constants/i18n';

/**
 * Study year choices (owner decision 2026-12-08): Year 1 to Year 5, then "Other" for anything after Year 5. "Other" is
 * saved as 6 (the column only requires a positive number, so no migration); any saved year above 5 reads as "Other".
 */
const MAX_LISTED_YEAR = 5;
export const OTHER_STUDY_YEAR = String(MAX_LISTED_YEAR + 1);
const STUDY_YEAR_IDS = [...Array.from({ length: MAX_LISTED_YEAR }, (_, index) => String(index + 1)), OTHER_STUDY_YEAR];
const TEXT_MAX = 120;

/** The picker id for a saved study year: '' when unset, "Other" for anything above Year 5. */
export function studyYearId(year: number | null | undefined) {
  if (!year) return '';
  return year > MAX_LISTED_YEAR ? OTHER_STUDY_YEAR : String(year);
}

/** How a saved study year reads, e.g. on the Profile chip. */
export function studyYearLabel(year: number, t: (key: TranslationKey, values?: Record<string, string | number>) => string) {
  return year > MAX_LISTED_YEAR ? t('academic.yearOther') : t('academic.year', { year });
}

/** The university to start a form with: the saved one, or UMPSA for profiles saved before the choice existed. */
export const initialUniversity = (saved: string | null | undefined) => saved?.trim() || UMPSA_NAME;

/** Only UMPSA has a faculty and programme catalogue for now; any other university types its own. */
const usesCatalogue = (university: string) => university.trim() === UMPSA_NAME;

type Errors = { university?: string; faculty?: string; programme?: string; studyYear?: string };

/**
 * University (a searchable list of Malaysian universities plus "Other" with a typed name, owner decision 2026-12-09),
 * then faculty and programme: picked from the UMPSA catalogue for UMPSA, typed for any other university.
 * `variant="row"`: compact rows with dividers for a grouped white card (Edit profile); the accessible names are unchanged.
 */
export function AcademicFields({ university, faculty, programme, studyYear, onUniversityChange, onFacultyChange, onProgrammeChange, onStudyYearChange, errors, variant = 'field' }: {
  university: string;
  faculty: string;
  programme: string;
  studyYear: string;
  onUniversityChange: (value: string) => void;
  onFacultyChange: (value: string) => void;
  onProgrammeChange: (value: string) => void;
  onStudyYearChange: (value: string) => void;
  errors?: Errors;
  variant?: 'field' | 'row';
}) {
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const listed = universityForName(university);
  const [typing, setTyping] = useState(() => !listed && !!university.trim());
  const universityOptions = [...UNIVERSITIES.map((entry) => ({ id: entry.id, label: universityLabel(entry) })), { id: OTHER_UNIVERSITY_ID, label: t('academic.universityOther') }];
  const universityId = typing ? OTHER_UNIVERSITY_ID : listed?.id ?? null;
  const catalogue = !typing && usesCatalogue(university);
  const studyYears = STUDY_YEAR_IDS.map((id) => ({ id, label: id === OTHER_STUDY_YEAR ? t('academic.yearOtherOption') : t('academic.year', { year: id }) }));
  const selectedFaculty = catalogue ? facultyForLabel(faculty) : undefined;
  const programmeOptions = selectedFaculty?.programmes ?? [];
  const selectedProgramme = catalogue ? programmeForLabel(faculty, programme) : undefined;

  // A different university has different faculties, so the faculty and programme start empty again.
  const chooseUniversity = (id: string) => {
    const next = id === OTHER_UNIVERSITY_ID ? '' : UNIVERSITIES.find((entry) => entry.id === id)?.name ?? '';
    if (id === universityId) return;
    setTyping(id === OTHER_UNIVERSITY_ID);
    onUniversityChange(next);
    onFacultyChange('');
    onProgrammeChange('');
  };
  // Typing UMPSA's full name under "Other" picks UMPSA itself, so its faculty list and checks apply.
  const typeUniversity = (value: string) => {
    if (value.trim().toLowerCase() === UMPSA_NAME.toLowerCase()) chooseUniversity(UMPSA_ID);
    else onUniversityChange(value);
  };
  const chooseFaculty = (id: string) => {
    const next = UMPSA_FACULTIES.find((entry) => entry.id === id)?.label ?? '';
    if (next !== faculty) onProgrammeChange('');
    onFacultyChange(next);
  };

  if (variant === 'row') {
    const divider = <View style={[styles.divider, { backgroundColor: tokens.border }]} />;
    const note = (text: string) => <Text style={[styles.rowNote, { color: tokens.cardMutedText }]}>{text}</Text>;
    const input = (label: string, value: string, onChange: (value: string) => void, placeholder: string, error?: string, testID?: string) => <View style={styles.rowField}>
      <View style={styles.inputRow}>
        <Text style={[styles.inputRowLabel, { color: tokens.cardText }]}>{label}</Text>
        <TextInput testID={testID} value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={tokens.subtleText} maxLength={TEXT_MAX}
          accessibilityLabel={label} selectionColor={tokens.pageAccent} style={[styles.inputRowValue, { color: tokens.cardText }]} />
      </View>
      {error && <Text style={[styles.rowError, { color: tokens.cardErrorText }]}>{error}</Text>}
    </View>;
    return (
      <>
        <SelectionField variant="row" labelOnCard searchable testID="academic-university" label={t('academic.university')} value={universityId} placeholder={t('academic.universityPlaceholder')}
          options={universityOptions} displayValue={listed?.short} onSelect={chooseUniversity} error={typing ? undefined : errors?.university} />
        {typing && <>{divider}{input(t('academic.universityName'), university, typeUniversity, t('academic.universityNamePlaceholder'), errors?.university, 'academic-university-name')}</>}
        {divider}
        {catalogue ? <>
          <SelectionField variant="row" labelOnCard label={t('academic.faculty')} value={selectedFaculty?.id ?? null} placeholder={t('academic.facultyPlaceholder')} options={UMPSA_FACULTIES} onSelect={chooseFaculty} error={errors?.faculty} />
          {!!faculty && !selectedFaculty && note(t('academic.legacyFaculty', { value: faculty }))}
          {programmeOptions.length > 0 ? <>
            {divider}
            <SelectionField variant="row" labelOnCard label={t('academic.programme')} value={selectedProgramme?.id ?? null} placeholder={t('academic.programmePlaceholder')} options={programmeOptions}
              onSelect={(id) => onProgrammeChange(programmeOptions.find((entry) => entry.id === id)?.label ?? '')} error={errors?.programme} />
            {!!programme && !selectedProgramme && note(t('academic.legacyProgramme', { value: programme }))}
          </> : selectedFaculty ? <>{divider}{input(t('academic.programmeOptional'), programme, onProgrammeChange, t('academic.programmeTypePlaceholder'), undefined, 'academic-programme-text')}</> : null}
        </> : <>
          {input(t('academic.faculty'), faculty, onFacultyChange, t('academic.facultyTypePlaceholder'), errors?.faculty, 'academic-faculty-text')}
          {divider}
          {input(t('academic.programmeOptional'), programme, onProgrammeChange, t('academic.programmeTypePlaceholder'), undefined, 'academic-programme-text')}
        </>}
        {divider}
        <SelectionField variant="row" labelOnCard label={t('academic.studyYear')} value={studyYear || null} placeholder={t('academic.yearPlaceholder')} options={studyYears} onSelect={onStudyYearChange} error={errors?.studyYear} />
      </>
    );
  }

  return (
    <>
      <SelectionField searchable testID="academic-university" label={t('academic.university')} value={universityId} placeholder={t('academic.universityPlaceholder')}
        options={universityOptions} onSelect={chooseUniversity} error={typing ? undefined : errors?.university} />
      {typing && <FormField label={t('academic.universityName')} value={university} onChangeText={typeUniversity} placeholder={t('academic.universityNamePlaceholder')} error={errors?.university} />}
      {catalogue ? <>
        <SelectionField
          label={t('academic.faculty')}
          value={selectedFaculty?.id ?? null}
          placeholder={t('academic.facultyPlaceholder')}
          options={UMPSA_FACULTIES}
          onSelect={chooseFaculty}
          error={errors?.faculty}
        />
        {!!faculty && !selectedFaculty && <Text style={[styles.futureMessage, { color: tokens.mutedText }]}>{t('academic.legacyFaculty', { value: faculty })}</Text>}
        {programmeOptions.length > 0 ? (
          <View style={styles.programmeField}>
            <SelectionField
              label={t('academic.programme')}
              value={selectedProgramme?.id ?? null}
              placeholder={t('academic.programmePlaceholder')}
              options={programmeOptions}
              onSelect={(id) => onProgrammeChange(programmeOptions.find((entry) => entry.id === id)?.label ?? '')}
              error={errors?.programme}
            />
            {!!programme && !selectedProgramme && <Text style={[styles.futureMessage, { color: tokens.mutedText }]}>{t('academic.legacyProgramme', { value: programme })}</Text>}
          </View>
        ) : selectedFaculty ? (
          <FormField label={t('academic.programmeOptional')} value={programme} onChangeText={onProgrammeChange} placeholder={t('academic.programmeTypePlaceholder')} />
        ) : null}
      </> : <>
        <FormField label={t('academic.faculty')} value={faculty} onChangeText={onFacultyChange} placeholder={t('academic.facultyTypePlaceholder')} error={errors?.faculty} />
        <FormField label={t('academic.programmeOptional')} value={programme} onChangeText={onProgrammeChange} placeholder={t('academic.programmeTypePlaceholder')} />
      </>}
      <SelectionField
        label={t('academic.studyYear')}
        value={studyYear || null}
        placeholder={t('academic.yearPlaceholder')}
        options={studyYears}
        onSelect={onStudyYearChange}
        error={errors?.studyYear}
      />
    </>
  );
}

export function validateAcademicFields(university: string, faculty: string, programme: string, studyYear: string, t: (key: TranslationKey) => string): Errors {
  const year = !STUDY_YEAR_IDS.includes(studyYear) ? t('academic.yearRequired') : undefined;
  if (!university.trim()) return { university: t('academic.universityRequired'), faculty: !faculty.trim() ? t('academic.facultyTypeRequired') : undefined, studyYear: year };
  if (!usesCatalogue(university)) return { faculty: !faculty.trim() ? t('academic.facultyTypeRequired') : undefined, studyYear: year };
  const selectedFaculty = facultyForLabel(faculty);
  return {
    faculty: !selectedFaculty ? t('academic.facultyRequired') : undefined,
    programme: selectedFaculty?.programmes.length && !programmeForLabel(faculty, programme) ? t('academic.programmeRequired') : undefined,
    studyYear: year,
  };
}

/** The `profiles` columns to save. A UMPSA faculty without a programme list, like any other university, types an optional programme. */
export function academicValues(university: string, faculty: string, programme: string) {
  const name = university.trim();
  const catalogue = usesCatalogue(name);
  return {
    university: name,
    faculty: faculty.trim(),
    programme: catalogue && facultyForLabel(faculty.trim())?.programmes.length ? programme.trim() : programme.trim() || null,
  };
}

const styles = StyleSheet.create({
  programmeField: { gap: spacing.space2 },
  futureMessage: { ...typography.label, color: colors.textSecondary, lineHeight: 19, marginTop: -spacing.space2 },
  divider: { height: StyleSheet.hairlineWidth },
  rowField: { gap: spacing.space1 },
  inputRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.space3 },
  inputRowLabel: { ...typography.body, flexShrink: 0, maxWidth: '45%' },
  inputRowValue: { ...typography.body, flex: 1, minHeight: 44, textAlign: 'right', borderRadius: radius.radiusSm },
  rowError: { ...typography.label, paddingBottom: spacing.space2 },
  rowNote: { ...typography.label, lineHeight: 19, paddingBottom: spacing.space2 },
});
