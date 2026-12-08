import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import type { ComponentProps } from 'react';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Text } from '@/components/AppText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { PrimaryButton } from '@/components/auth/PrimaryButton';
import { AcademicFields, academicValues, initialUniversity, studyYearId, validateAcademicFields } from '@/components/profile/AcademicFields';
import { AvatarPicker } from '@/components/profile/AvatarPicker';
import { SelectionField } from '@/components/profile/SelectionField';
import { isAvatarId, resolveAvatarId } from '@/constants/avatars';
import { DEFAULT_REMINDER_TIMING, REMINDER_OPTIONS } from '@/constants/reminder-timing';
import { colors, profileAccents, radius, spacing, typography } from '@/constants/theme';
import { programmeForLabel } from '@/constants/umpsa-academic-catalog';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

type IconName = ComponentProps<typeof Ionicons>['name'];

const ON_BRAND_MUTED = 'rgba(255,255,255,0.86)';

type FieldErrors =Partial<Record<'fullName' | 'university' | 'faculty' | 'programme' | 'studyYear' | 'avatar' | 'reminder', string>>;

export default function EditProfileScreen() {
  const { profile, session, refreshProfile } = useAuth();
  const insets = useSafeAreaInsets();
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [university, setUniversity] = useState(initialUniversity(profile?.university));
  const [faculty, setFaculty] = useState(profile?.faculty ?? '');
  const [programme, setProgramme] = useState(programmeForLabel(profile?.faculty, profile?.programme)?.label ?? profile?.programme ?? '');
  const [studyYear, setStudyYear] = useState(studyYearId(profile?.study_year));
  const [avatarId, setAvatarId] = useState(() => resolveAvatarId(profile?.avatar_id));
  const [reminderTiming, setReminderTiming] = useState(profile?.default_reminder_timing ?? DEFAULT_REMINDER_TIMING);
  const reminderOptions = REMINDER_OPTIONS.map((option) => ({ id: option.id, label: t(`reminder.${option.id}`) }));
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    const validation: FieldErrors = {
      fullName: !fullName.trim() ? t('common.nameRequired') : undefined,
      ...validateAcademicFields(university, faculty, programme, studyYear, t),
      avatar: !isAvatarId(avatarId) ? t('common.avatarRequired') : undefined,
      reminder: !REMINDER_OPTIONS.some((option) => option.id === reminderTiming) ? t('edit.reminderRequired') : undefined,
    };
    setFieldErrors(validation);
    if (Object.values(validation).some(Boolean) || !session) return;

    setSaving(true);
    setError(null);
    try {
      const { data, error: updateError } = await supabase
        .from('profiles')
        .update({
          full_name: fullName.trim(),
          ...academicValues(university, faculty, programme),
          study_year: Number(studyYear),
          avatar_id: avatarId,
          default_reminder_timing: reminderTiming,
        })
        .eq('id', session.user.id)
        .select('id')
        .single();

      if (updateError || !data) {
        setError(t('common.saveError'));
        return;
      }
      const refreshed = await refreshProfile();
      if (!refreshed) {
        setError(t('edit.refreshError'));
        return;
      }
      router.replace({ pathname: '/(tabs)/profile', params: { updated: '1' } });
    } catch {
      setError(t('common.saveNetworkError'));
    } finally {
      setSaving(false);
    }
  }

  if (!profile || !session) {
    return <View style={[styles.empty, { backgroundColor: tokens.screenBackground }]}><Text style={[styles.emptyTitle, { color: tokens.screenText }]}>{t('common.unavailable')}</Text><Text style={[styles.subtitle, { color: tokens.mutedText }]}>{t('common.trySoon')}</Text><PrimaryButton onPress={() => router.back()}>{t('common.back')}</PrimaryButton></View>;
  }

  return (
    <KeyboardAvoidingView style={[styles.fill, { backgroundColor: tokens.screenBackground }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={[styles.fill, { backgroundColor: tokens.screenBackground }]} contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.space4, paddingBottom: insets.bottom + spacing.space8 }]} keyboardShouldPersistTaps="handled">
        <View style={styles.inner}>
          <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('common.backToProfile')} style={styles.back}><Ionicons name="arrow-back" size={22} color={tokens.screenText} /></Pressable>
          <Text style={[styles.title, { color: tokens.screenText }]}>{t('profile.edit')}</Text>

          {/* One blue card (owner requests 2026-12-08: more colour, shorter page): the live preview with the locked
              email, the name field, and the avatars as one swipeable row. */}
          <LinearGradient testID="edit-preview" colors={colors.brandGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.preview}>
            <View style={styles.previewRow}>
              <View style={styles.avatarRing}><Avatar id={avatarId} size={60} /></View>
              <View style={styles.previewText}>
                <Text style={styles.previewName} numberOfLines={2}>{fullName.trim() || t('edit.fallbackName')}</Text>
                <View style={styles.emailLine}>
                  <Ionicons name="lock-closed" size={12} color={ON_BRAND_MUTED} />
                  <Text style={styles.previewEmail} numberOfLines={1}>{profile.email ?? session.user.email ?? t('edit.emailUnavailable')}</Text>
                </View>
                <Text style={styles.previewHint}>{t('edit.emailHint')}</Text>
              </View>
            </View>

            <Text style={styles.onBrandLabel}>{t('common.fullName')}</Text>
            <TextInput value={fullName} onChangeText={setFullName} placeholder={t('common.fullNamePlaceholder')} placeholderTextColor={tokens.subtleText}
              accessibilityLabel={t('common.fullName')} autoComplete="name" textContentType="name"
              style={[styles.nameInput, { color: tokens.cardText, backgroundColor: tokens.cardBackground }, fieldErrors.fullName && styles.nameInputError]} />
            {fieldErrors.fullName && <Text style={styles.onBrandError}>{fieldErrors.fullName}</Text>}

            <Text style={styles.onBrandLabel}>{t('avatar.title')}</Text>
            <AvatarPicker value={avatarId} onChange={setAvatarId} error={fieldErrors.avatar} variant="strip" />
          </LinearGradient>

          <SectionHead icon="school-outline" accent={profileAccents.faculty} title={t('edit.studiesSection')} />
          <View style={[styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
            <AcademicFields variant="row" university={university} onUniversityChange={setUniversity} faculty={faculty} programme={programme} studyYear={studyYear} onFacultyChange={setFaculty} onProgrammeChange={setProgramme} onStudyYearChange={setStudyYear} errors={fieldErrors} />
          </View>

          <SectionHead icon="notifications-outline" accent={profileAccents.language} title={t('edit.reminderSection')} />
          <View style={[styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
            <SelectionField variant="row" labelOnCard label={t('edit.reminder')} value={reminderTiming} placeholder={t('edit.reminderPlaceholder')} options={reminderOptions} onSelect={setReminderTiming} error={fieldErrors.reminder} />
          </View>

          <View style={styles.footer}>
            {error && <Text style={[styles.error, { color: tokens.errorText }]} accessibilityRole="alert">{error}</Text>}
            <PrimaryButton onPress={() => { void handleSave(); }} loading={saving}>{t('edit.save')}</PrimaryButton>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** A section heading with its own coloured icon tile, as the Profile and Settings rows. */
function SectionHead({ icon, accent, title, hint }: { icon: IconName; accent: string; title: string; hint?: string }) {
  const { tokens } = useAppearance();
  return <View style={styles.sectionHead}>
    <View style={[styles.tile, { backgroundColor: `${accent}1A` }]}><Ionicons name={icon} size={18} color={accent} /></View>
    <View style={styles.sectionCopy}>
      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: tokens.screenText }]}>{title}</Text>
      {hint && <Text style={[styles.sectionHint, { color: tokens.mutedText }]}>{hint}</Text>}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, paddingHorizontal: spacing.space6 },
  inner: { width: '100%', maxWidth: 520, alignSelf: 'center' },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -spacing.space3, marginBottom: spacing.space3 },
  title: { ...typography.screenTitle, color: colors.textPrimary },
  subtitle: { ...typography.body, color: colors.textSecondary, lineHeight: 23, marginTop: spacing.space2 },
  preview: { marginTop: spacing.space4, padding: spacing.space4, borderRadius: radius.radiusLg, overflow: 'hidden' },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space4 },
  onBrandLabel: { ...typography.label, fontWeight: '700', color: colors.white, marginTop: spacing.space4, marginBottom: spacing.space2 },
  nameInput: { ...typography.body, minHeight: 48, paddingHorizontal: spacing.space4, borderRadius: radius.radiusMd, borderWidth: 2, borderColor: 'transparent' },
  nameInputError: { borderColor: '#FFD0D0' },
  onBrandError: { ...typography.label, fontWeight: '700', color: colors.white, marginTop: spacing.space1 },
  card: { borderRadius: radius.radiusLg, borderWidth: 1, paddingHorizontal: spacing.space4, paddingVertical: spacing.space1 },
  avatarRing: { padding: 3, borderRadius: radius.radiusFull, backgroundColor: 'rgba(255,255,255,0.28)' },
  previewText: { flex: 1, gap: 2 },
  previewName: { ...typography.sectionTitle, color: colors.white },
  emailLine: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  previewEmail: { ...typography.label, color: ON_BRAND_MUTED, flexShrink: 1 },
  previewHint: { ...typography.label, fontSize: 12, color: 'rgba(255,255,255,0.72)', marginTop: 2 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.space3, marginTop: spacing.space5, marginBottom: spacing.space2 },
  tile: { width: 34, height: 34, borderRadius: radius.radiusSm, alignItems: 'center', justifyContent: 'center' },
  sectionCopy: { flex: 1, gap: 1 },
  sectionTitle: { ...typography.body, fontWeight: '700' },
  sectionHint: { ...typography.label },
  footer: { gap: spacing.space3, marginTop: spacing.space6 },
  error: { ...typography.label, color: colors.danger, lineHeight: 19 },
  empty: { flex: 1, justifyContent: 'center', gap: spacing.space4, padding: spacing.space6, backgroundColor: colors.background },
  emptyTitle: { ...typography.sectionTitle, color: colors.textPrimary },
});
