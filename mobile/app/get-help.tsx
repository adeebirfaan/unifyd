import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { buttonStyle } from '@/components/AppButton';
import { Text } from '@/components/AppText';

import { HelpRow, HelpSection } from '@/components/mind/HelpSection';
import { NeedHelp } from '@/components/mind/NeedHelp';
import { TrustedContactsCard } from '@/components/mind/TrustedContactsCard';
import { Screen } from '@/components/Screen';
import { SUPPORT_LINES, UMPSA_COUNSELLING } from '@/constants/supportLines';
import { colors, profileAccents, radius, spacing, typography } from '@/constants/theme';
import { isTailoredUniversity } from '@/constants/universities';
import { useAuth } from '@/providers/AuthProvider';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

// Wellbeing Phase 1 (SRS-FR-1101): static help contacts. Unifyd sends nothing itself; "My people" (2026-12-22) are read from this phone only.
// Calm by design (design system "Wellbeing support"): few words, no alarm colours, no gradient, no Poof.
// Refined 2026-12-22 (owner: less crowded, like the other pages): three HelpSections that fold like a dropdown, the
// hours in the Pusat Sejahtera row, and one quiet footer. The help lines start open, so urgent help is never behind a tap.
// Each section has its own `profileAccents` hue, as Settings: My people purple, counsellor teal (as Studies in Edit profile), help lines blue.
export default function GetHelpScreen() {
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const { profile } = useAuth();
  const [linkError, setLinkError] = useState(false);

  function open(url: string) {
    setLinkError(false);
    Linking.openURL(url).catch(() => setLinkError(true));
  }

  const centre = t('wellbeing.help.centre');
  // "Name: number" labels show as the name, with the number on a small line under it (less text per line).
  const split = (full: string): [string, string | undefined] => { const cut = full.lastIndexOf(': '); return cut > 0 ? [full.slice(0, cut), full.slice(cut + 2)] : [full, undefined]; };
  const [centreName, centreNumber] = split(centre);
  return (
    <Screen>
      <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('common.back')} style={styles.back}>
        <Ionicons name="arrow-back" size={22} color={tokens.screenText} />
      </Pressable>
      <Text accessibilityRole="header" style={[styles.title, { color: tokens.screenText }]}>{t('wellbeing.help.title')}</Text>

      {/* "I need help" (2026-12-24, lecturer feedback): a ready message to one of My people; the student presses Send. */}
      <NeedHelp />

      {/* My people next (2026-12-22, lecturer feedback): the student's own trusted contacts, saved on this phone only. */}
      <TrustedContactsCard onLinkError={() => setLinkError(true)} />

      {/* The UMPSA counsellor section is for UMPSA students only (owner decision 2026-12-09); others get a general pointer. */}
      {!isTailoredUniversity(profile?.university) ? <HelpSection testID="help-counsellor-general" icon="school-outline" accent={profileAccents.faculty} title={t('wellbeing.help.uniTitle')}>
        <Text style={[styles.body, { color: tokens.cardMutedText }]}>{t('wellbeing.help.uniBody')}</Text>
      </HelpSection> : <HelpSection testID="help-counsellor" icon="school-outline" accent={profileAccents.faculty} title={t('wellbeing.help.counsellorTitle')}>
        <View style={styles.book}>
          <Pressable testID="help-book" accessibilityRole="link" accessibilityLabel={t('wellbeing.help.bookA11y')} onPress={() => open(UMPSA_COUNSELLING.bookingUrl)}
            style={({ pressed }) => [styles.primary, buttonStyle('primary', tokens), pressed && styles.pressed]}>
            <Ionicons name="calendar-outline" size={20} color={colors.white} />
            <Text style={styles.primaryText}>{t('wellbeing.help.book')}</Text>
          </Pressable>
          <Text style={[styles.path, { color: tokens.cardMutedText }]}>{t('wellbeing.help.bookPath')}</Text>
        </View>
        <HelpRow testID="help-counsellors" accent={profileAccents.faculty} label={t('wellbeing.help.counsellors')} accessibilityLabel={t('wellbeing.help.counsellors')} onPress={() => open(UMPSA_COUNSELLING.counsellorsUrl)} />
        <HelpRow testID="help-centre" accent={profileAccents.faculty} call label={centreName} detail={[centreNumber, t('wellbeing.help.centreHours')].filter(Boolean).join(' · ')} accessibilityLabel={`${t('poof.call', { name: centre })}, ${t('wellbeing.help.centreHours')}`} onPress={() => open(`tel:${UMPSA_COUNSELLING.tel}`)} />
      </HelpSection>}

      <HelpSection testID="help-now" defaultOpen icon="chatbubbles-outline" accent={profileAccents.university} title={t('wellbeing.help.nowTitle')}>
        {[SUPPORT_LINES[1], SUPPORT_LINES[2], SUPPORT_LINES[0]].map((line, index) => {
          const full = t(line.key);
          const [name, number] = split(full);
          return <HelpRow key={line.tel} first={index === 0} testID={`help-line-${line.tel}`} accent={profileAccents.university} call label={name}
            detail={number} accessibilityLabel={t('poof.call', { name: full })} onPress={() => open(`tel:${line.tel}`)} />;
        })}
      </HelpSection>

      {linkError && <Text accessibilityRole="alert" style={[styles.note, { color: tokens.mutedText }]}>{t('wellbeing.help.linkError')}</Text>}
      <Text style={[styles.note, { color: tokens.mutedText }]}>{t('wellbeing.help.footer')}</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -spacing.space3 },
  title: { ...typography.screenTitle, marginBottom: spacing.space4 },
  body: { ...typography.body, lineHeight: 23, paddingVertical: spacing.space4 },
  book: { gap: spacing.space2, paddingTop: spacing.space4, paddingBottom: spacing.space3 },
  primary: { minHeight: 52, borderRadius: radius.radiusMd, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.space2, paddingHorizontal: spacing.space5 },
  primaryText: { ...typography.body, fontWeight: '700', color: colors.white },
  path: { ...typography.label, fontSize: 12, lineHeight: 16 },
  pressed: { opacity: 0.7 },
  note: { ...typography.label, lineHeight: 18, textAlign: 'center' },
});
