import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import type { ComponentProps } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/AppText';

import type { TranslationKey } from '@/constants/i18n';
import { colors, profileAccents, radius, spacing, typography } from '@/constants/theme';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

type IconName = ComponentProps<typeof Ionicons>['name'];
type LegalSection = { title: TranslationKey; body: TranslationKey; icon: IconName; accent: string };
type LegalDocument = { title: TranslationKey; updated: TranslationKey; glance?: readonly { icon: IconName; text: TranslationKey }[]; sections: readonly LegalSection[] };

const A = profileAccents;

// Privacy Policy rewritten 2026-12-08 to match the app as built (CLAUDE.md §1, §4, §5); Terms unchanged.
const documents: Record<'privacy' | 'terms', LegalDocument> = {
  privacy: {
    title: 'legal.privacyTitle',
    updated: 'legal.privacyUpdated',
    glance: [
      { icon: 'lock-closed', text: 'legal.privacy.glance.onlyYou' },
      { icon: 'receipt', text: 'legal.privacy.glance.noPhotos' },
      { icon: 'sparkles', text: 'legal.privacy.glance.totals' },
      { icon: 'card', text: 'legal.privacy.glance.noBank' },
    ],
    sections: [
      { title: 'legal.privacy.purpose.title', body: 'legal.privacy.purpose.body', icon: 'information-circle-outline', accent: A.university },
      { title: 'legal.privacy.collected.title', body: 'legal.privacy.collected.body', icon: 'person-circle-outline', accent: A.programme },
      { title: 'legal.privacy.device.title', body: 'legal.privacy.device.body', icon: 'phone-portrait-outline', accent: A.tour },
      { title: 'legal.privacy.needHelp.title', body: 'legal.privacy.needHelp.body', icon: 'location-outline', accent: A.language },
      { title: 'legal.privacy.use.title', body: 'legal.privacy.use.body', icon: 'checkmark-done-outline', accent: A.faculty },
      { title: 'legal.privacy.storage.title', body: 'legal.privacy.storage.body', icon: 'server-outline', accent: A.university },
      { title: 'legal.privacy.ocr.title', body: 'legal.privacy.ocr.body', icon: 'scan-outline', accent: A.language },
      { title: 'legal.privacy.ai.title', body: 'legal.privacy.ai.body', icon: 'chatbubbles-outline', accent: A.programme },
      { title: 'legal.privacy.wellbeing.title', body: 'legal.privacy.wellbeing.body', icon: 'heart-outline', accent: A.legal },
      { title: 'legal.privacy.journal.title', body: 'legal.privacy.journal.body', icon: 'book-outline', accent: A.programme },
      { title: 'legal.privacy.choices.title', body: 'legal.privacy.choices.body', icon: 'create-outline', accent: A.faculty },
      { title: 'legal.privacy.limit.title', body: 'legal.privacy.limit.body', icon: 'school-outline', accent: A.settings },
    ],
  },
  terms: {
    title: 'legal.termsTitle',
    updated: 'legal.lastUpdated',
    sections: [
      { title: 'legal.terms.acceptance.title', body: 'legal.terms.acceptance.body', icon: 'checkmark-circle-outline', accent: A.university },
      { title: 'legal.terms.responsible.title', body: 'legal.terms.responsible.body', icon: 'hand-left-outline', accent: A.faculty },
      { title: 'legal.terms.account.title', body: 'legal.terms.account.body', icon: 'person-outline', accent: A.programme },
      { title: 'legal.terms.accuracy.title', body: 'legal.terms.accuracy.body', icon: 'calculator-outline', accent: A.language },
      { title: 'legal.terms.advice.title', body: 'legal.terms.advice.body', icon: 'medkit-outline', accent: A.legal },
      { title: 'legal.terms.ai.title', body: 'legal.terms.ai.body', icon: 'sparkles-outline', accent: A.tour },
      { title: 'legal.terms.changes.title', body: 'legal.terms.changes.body', icon: 'refresh-outline', accent: A.settings },
      { title: 'legal.terms.contact.title', body: 'legal.terms.contact.body', icon: 'mail-outline', accent: A.university },
    ],
  },
};

/**
 * Privacy Policy and Terms of Use (refined 2026-12-08, owner requests: match the coloured Profile; less scrolling).
 * The back button stays fixed at the top; the title is left-aligned below it, as on the other pages. Then the date, for privacy a gradient "At a glance" card, then
 * one grouped card where each topic is a row with a coloured icon that opens its text on tap.
 */
export function LegalPage({ document }: { document: 'privacy' | 'terms' }) {
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const content = documents[document];
  const [open, setOpen] = useState<ReadonlySet<TranslationKey>>(new Set());
  const toggle = (key: TranslationKey) => setOpen((current) => {
    const next = new Set(current);
    if (!next.delete(key)) next.add(key);
    return next;
  });

  return (
    <View style={[styles.page, { backgroundColor: tokens.screenBackground }]}>
      <View style={[styles.topBar, { paddingTop: insets.top + spacing.space2, backgroundColor: tokens.screenBackground }]}>
        <View style={styles.topInner}>
          <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('common.back')} style={styles.iconButton}>
            <Ionicons name="arrow-back" size={22} color={tokens.screenText} />
          </Pressable>
        </View>
      </View>

      <ScrollView style={styles.page} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.inner}>
          <Text accessibilityRole="header" style={[styles.title, { color: tokens.screenText }]}>{t(content.title)}</Text>
          <View style={[styles.updated, { backgroundColor: tokens.cardElevated }]}>
            <Ionicons name="time-outline" size={14} color={tokens.mutedText} />
            <Text style={[styles.updatedText, { color: tokens.mutedText }]}>{t(content.updated)}</Text>
          </View>

          {content.glance && <LinearGradient testID="legal-glance" colors={colors.brandGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.glance}>
            <Text accessibilityRole="header" style={styles.glanceTitle}>{t('legal.privacy.glance.title')}</Text>
            {content.glance.map((point) => (
              <View key={point.text} style={styles.glanceRow}>
                <View style={styles.glanceIcon}><Ionicons name={point.icon} size={16} color={colors.white} /></View>
                <Text style={styles.glanceText}>{t(point.text)}</Text>
              </View>
            ))}
          </LinearGradient>}

          <View style={[styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
            {content.sections.map((section, index) => {
              const expanded = open.has(section.title);
              return (
                <View key={section.title} style={index > 0 && [styles.divider, { borderTopColor: tokens.border }]}>
                  <Pressable onPress={() => toggle(section.title)} accessibilityRole="button" accessibilityState={{ expanded }} aria-expanded={expanded}
                    style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                    <View style={[styles.tile, { backgroundColor: `${section.accent}1A` }]}><Ionicons name={section.icon} size={19} color={section.accent} /></View>
                    <Text accessibilityRole="header" style={[styles.sectionTitle, { color: tokens.cardText }]}>{t(section.title)}</Text>
                    <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={tokens.cardMutedText} />
                  </Pressable>
                  {expanded && <Text style={[styles.body, { color: tokens.cardMutedText }]}>{t(section.body)}</Text>}
                </View>
              );
            })}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  topBar: { paddingHorizontal: spacing.space6, paddingBottom: spacing.space1 },
  topInner: { width: '100%', maxWidth: 520, alignSelf: 'center', flexDirection: 'row', alignItems: 'center' },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -spacing.space3 },
  title: { ...typography.screenTitle },
  content: { flexGrow: 1, paddingHorizontal: spacing.space6, paddingTop: spacing.space2, paddingBottom: 112 },
  inner: { width: '100%', maxWidth: 520, alignSelf: 'center' },
  updated: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.space2, marginBottom: spacing.space4, paddingVertical: 6, paddingHorizontal: spacing.space3, borderRadius: radius.radiusFull },
  updatedText: { ...typography.label, fontWeight: '600' },
  glance: { borderRadius: radius.radiusLg, padding: spacing.space5, gap: spacing.space3, marginBottom: spacing.space4 },
  glanceTitle: { ...typography.label, fontWeight: '700', letterSpacing: 1, color: colors.white, opacity: 0.9, textTransform: 'uppercase' },
  glanceRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space3 },
  glanceIcon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(6,36,102,0.26)' },
  glanceText: { ...typography.body, fontWeight: '600', color: colors.white, flex: 1 },
  card: { borderRadius: radius.radiusLg, borderWidth: 1, paddingHorizontal: spacing.space4 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.space3, minHeight: 60, paddingVertical: spacing.space3 },
  pressed: { opacity: 0.6 },
  tile: { width: 36, height: 36, borderRadius: radius.radiusSm, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { ...typography.body, fontWeight: '700', flex: 1 },
  body: { ...typography.body, lineHeight: 24, paddingLeft: 36 + spacing.space3, paddingBottom: spacing.space4 },
});
