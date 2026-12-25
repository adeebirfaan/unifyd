import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import type { ComponentProps } from 'react';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { buttonColors, buttonStyle } from '@/components/AppButton';
import { Text } from '@/components/AppText';

import { Avatar } from '@/components/Avatar';
import { FinanceToast } from '@/components/finance/FinanceToast';
import type { ToastMessage } from '@/components/finance/FinanceToast';
import { FLAME } from '@/components/home/StreakStrip';
import { studyYearLabel } from '@/components/profile/AcademicFields';
import { Screen } from '@/components/Screen';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { useFocusEffect } from '@/hooks/useFocusEffect';
import { useStreakCount } from '@/hooks/useStreak';
import { useAuth } from '@/providers/AuthProvider';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** Text, tile and divider colours on the blue profile card. */
const ON_BRAND_MUTED = 'rgba(255,255,255,0.86)';
const ON_BRAND_FILL = 'rgba(255,255,255,0.18)';
const ON_BRAND_LINE = 'rgba(255,255,255,0.28)';

/**
 * Profile (refined 2026-12-08, owner requests: more colour, a left-aligned title, no "App" rows because Settings has
 * them). One blue gradient card: the avatar centred above the name, email and two chips (study year, streak), then the
 * studies on a soft inner panel; Edit profile is a pencil in its corner. Then Sign out; Settings is the gear. The unused default-reminder line was left out: that setting does
 * not drive any reminder (reminders are set per task), so showing it here would mislead.
 */
export default function ProfileScreen() {
  const { profile, session, signOut } = useAuth();
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const { updated } = useLocalSearchParams<{ updated?: string }>();
  const streak = useStreakCount(session?.user.id);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Edit profile returns here with updated=1 after a confirmed save. The shared pill toast (as "Budget saved.") shows
  // once and leaves by itself, then the parameter is cleared so it never shows again (owner request 2026-12-08).
  useFocusEffect(useCallback(() => {
    if (updated !== '1') return;
    setToast({ id: Date.now(), text: t('profile.saved') });
    router.setParams({ updated: undefined });
  }, [updated, t]));

  async function handleSignOut() {
    setLoading(true);
    setError(null);
    try {
      setError((await signOut()) ? t('common.signOutError') : null);
    } catch {
      setError(t('common.signOutError'));
    } finally {
      setLoading(false);
    }
  }

  const streakLabel = streak === null ? null : streak === 0 ? t('streak.start') : streak === 1 ? t('streak.countOne') : t('streak.countMany', { count: streak });

  return (
    <View style={styles.page}>
    <Screen>
      {/* Profile is reached from the Home avatar, so it offers a direct way back; Settings sits opposite. The title is
          left-aligned below, as on the other pages (owner request 2026-12-08). */}
      <View style={styles.topBar}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={() => router.navigate('/')} style={[styles.iconButton, styles.backButton]}><Ionicons name="arrow-back" size={22} color={tokens.screenText} /></Pressable>
        {profile && <Pressable onPress={() => router.push('/settings')} accessibilityRole="button" accessibilityLabel={t('profile.settings')} style={[styles.iconButton, styles.gearButton]}><Ionicons name="settings-outline" size={22} color={tokens.screenText} /></Pressable>}
      </View>
      <Text accessibilityRole="header" style={[styles.title, { color: tokens.screenText }]}>{t('tab.profile')}</Text>

      {!profile ? (
        <View style={[styles.card, styles.emptyCard, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
          <Text style={[styles.emptyTitle, { color: tokens.cardText }]}>{t('common.unavailable')}</Text>
          <Text style={[styles.emptyText, { color: tokens.cardMutedText }]}>{t('common.trySoon')}</Text>
        </View>
      ) : <>
        {/* The one blue card (owner requests 2026-12-08: keep it blue; then no "App" rows, which repeat Settings, and a
            slightly taller, calmer card): the avatar centred above the name, email and chips, then the studies on a soft
            inner panel. Two faint circles give the gradient depth. */}
        <LinearGradient testID="profile-hero" colors={colors.brandGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.heroCard}>
          <View pointerEvents="none" style={[styles.glow, styles.glowTop]} />
          <View pointerEvents="none" style={[styles.glow, styles.glowBottom]} />
          {/* Edit profile is a pencil in the card's corner (owner request 2026-12-08: saves space). */}
          <Pressable testID="profile-edit" onPress={() => router.push('/edit-profile')} accessibilityRole="button" accessibilityLabel={t('profile.edit')} hitSlop={6}
            style={({ pressed }) => [styles.editButton, pressed && styles.pressed]}>
            <Ionicons name="pencil" size={17} color={colors.white} />
          </Pressable>
          <View style={styles.hero}>
            <View style={styles.avatarHalo}><View style={styles.avatarRing}><Avatar id={profile.avatar_id} size={88} /></View></View>
            <Text style={styles.heroName} numberOfLines={2}>{profile.full_name || t('profile.fallbackName')}</Text>
            <Text style={styles.heroEmail} numberOfLines={1}>{profile.email ?? session?.user.email}</Text>
            <View style={styles.heroChips}>
                <View testID="profile-year" style={styles.heroChip}>
                  <Ionicons name="school-outline" size={14} color={colors.white} />
                  <Text style={styles.heroChipText}>{profile.study_year ? studyYearLabel(profile.study_year, t) : t('profile.yearUnset')}</Text>
                </View>
                {streakLabel && <Pressable testID="profile-streak" accessibilityRole="button" accessibilityLabel={t('streak.chipLabel', { streak: streakLabel })} onPress={() => router.push('/streak')}
                  style={({ pressed }) => [styles.heroChip, pressed && styles.pressed]}>
                  <Ionicons name="flame" size={14} color={FLAME} />
                  <Text style={styles.heroChipText}>{streakLabel}</Text>
                </Pressable>}
            </View>
          </View>
          <View style={styles.studies}>
            <Row icon="business-outline" label={t('academic.university')} value={profile.university || t('profile.notSet')} />
            {/* The study year is the header chip, so it is not repeated here. */}
            <Row icon="library-outline" label={t('academic.faculty')} value={profile.faculty || t('profile.facultyUnset')} last={!profile.programme} />
            {profile.programme ? <Row icon="book-outline" label={t('academic.programme')} value={profile.programme} last /> : null}
          </View>
        </LinearGradient>
      </>}
      <Pressable onPress={handleSignOut} disabled={loading} accessibilityRole="button" accessibilityState={{ disabled: loading, busy: loading }} style={[styles.action, buttonStyle('danger', tokens, true)]}>
        <Ionicons name="log-out-outline" size={21} color={buttonColors('danger', tokens, true).text} />
        <Text style={[styles.actionText, { color: buttonColors('danger', tokens, true).text }]}>{loading ? t('common.signingOut') : t('common.signOut')}</Text>
      </Pressable>
      {error && <Text style={[styles.error, { color: tokens.errorText }]} accessibilityRole="alert">{error}</Text>}
    </Screen>
    <FinanceToast testID="profile-toast" toast={toast} onDone={() => setToast(null)} />
    </View>
  );
}

/** One studies line on the blue card: a translucent white icon tile, the label, then the value. */
function Row({ icon, label, value, last = false }: { icon: IconName; label: string; value: string; last?: boolean }) {
  return <View accessible accessibilityLabel={`${label}: ${value}`} style={[styles.row, !last && styles.rowDivider]}>
    <View style={styles.tile}><Ionicons name={icon} size={19} color={colors.white} /></View>
    <View style={styles.rowCopy}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.space3 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  backButton: { marginLeft: -spacing.space3 },
  gearButton: { marginLeft: 'auto', marginRight: -spacing.space3 },
  title: { ...typography.screenTitle, marginBottom: spacing.space4 },
  pressed: { opacity: 0.75 },
  page: { flex: 1 },
  heroCard: { borderRadius: radius.radiusLg, padding: spacing.space4, paddingTop: spacing.space6, overflow: 'hidden' },
  glow: { position: 'absolute', borderRadius: radius.radiusFull, backgroundColor: 'rgba(255,255,255,0.09)' },
  glowTop: { width: 220, height: 220, top: -90, right: -70 },
  glowBottom: { width: 160, height: 160, bottom: -60, left: -50 },
  hero: { alignItems: 'center', gap: 2, paddingBottom: spacing.space5 },
  avatarHalo: { padding: 6, borderRadius: radius.radiusFull, backgroundColor: 'rgba(255,255,255,0.14)', marginBottom: spacing.space3 },
  avatarRing: { padding: 3, borderRadius: radius.radiusFull, backgroundColor: 'rgba(255,255,255,0.45)' },
  editButton: { position: 'absolute', top: spacing.space3, right: spacing.space3, zIndex: 1, width: 36, height: 36, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.22)' },
  heroName: { ...typography.sectionTitle, fontSize: 22, color: colors.white, textAlign: 'center' },
  heroEmail: { ...typography.label, color: ON_BRAND_MUTED },
  heroChips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.space2, marginTop: spacing.space3 },
  heroChip: { minHeight: 30, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: spacing.space3, borderRadius: radius.radiusFull, backgroundColor: 'rgba(6,36,102,0.26)' },
  heroChipText: { ...typography.label, fontWeight: '600', color: colors.white },
  studies: { borderRadius: radius.radiusMd, paddingHorizontal: spacing.space4, backgroundColor: 'rgba(255,255,255,0.13)' },
  card: { borderRadius: radius.radiusLg, borderWidth: 1, paddingHorizontal: spacing.space4 },
  emptyCard: { alignItems: 'center', paddingVertical: spacing.space6 },
  emptyTitle: { ...typography.sectionTitle, textAlign: 'center' },
  emptyText: { ...typography.body, textAlign: 'center', marginTop: spacing.space2 },
  row: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: spacing.space3, paddingVertical: spacing.space3 },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: ON_BRAND_LINE },
  tile: { width: 36, height: 36, borderRadius: radius.radiusSm, alignItems: 'center', justifyContent: 'center', backgroundColor: ON_BRAND_FILL },
  rowCopy: { flex: 1, gap: 2 },
  rowLabel: { ...typography.label, color: ON_BRAND_MUTED },
  rowValue: { ...typography.body, fontWeight: '600', color: colors.white },
  action: { minHeight: 54, marginTop: spacing.space5, paddingHorizontal: spacing.space4, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.space2 },
  actionText: { ...typography.body, fontWeight: '700' },
  error: { ...typography.label, marginTop: spacing.space3 },
});
