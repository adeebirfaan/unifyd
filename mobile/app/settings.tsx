import Ionicons from '@expo/vector-icons/Ionicons';
import Constants from 'expo-constants';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/AppText';

import { FinanceToast } from '@/components/finance/FinanceToast';
import type { ToastMessage } from '@/components/finance/FinanceToast';
import { Screen } from '@/components/Screen';
import { LANGUAGE_OPTIONS, translate } from '@/constants/i18n';
import type { LanguagePreference, TranslationKey } from '@/constants/i18n';
import { APPEARANCE_CHOICE, colors, profileAccents, radius, spacing, typography } from '@/constants/theme';
import type { ThemePreference } from '@/constants/theme';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

type IconName = ComponentProps<typeof Ionicons>['name'];
type Expandable = 'appearance' | 'language';

const appearanceOptions: ThemePreference[] = ['system', 'light', 'dark'];
const appVersion = Constants.expoConfig?.version ?? '1.0.0';

/**
 * Settings (refined 2026-12-08, owner request: it looked dull). Matches the coloured Profile: a small blue Unifyd card
 * with the logo and version, then labelled white cards whose rows each have a coloured icon tile. Language (and
 * Appearance, hidden while Light only) open in place to choose; a ticked row is the current choice.
 */
export default function SettingsScreen() {
  const { preference, savePreference, tokens } = useAppearance();
  const { language, saveLanguage, t } = useI18n();
  const [expandedSection, setExpandedSection] = useState<Expandable | null>(null);
  const [saving, setSaving] = useState<Expandable | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [error, setError] = useState<TranslationKey | null>(null);

  function toggle(section: Expandable) {
    if (saving) return;
    setExpandedSection((current) => current === section ? null : section);
    setError(null);
  }

  async function chooseAppearance(value: ThemePreference) {
    if (saving) return;
    if (value === preference) {
      toggle('appearance');
      return;
    }
    setSaving('appearance');
    setError(null);
    try {
      const result = await savePreference(value);
      if (result) setError('settings.saveError');
      else {
        setExpandedSection(null);
        setToast({ id: Date.now(), text: t('settings.saved') });
      }
    } catch {
      setError('settings.saveError');
    } finally {
      setSaving(null);
    }
  }

  async function chooseLanguage(value: LanguagePreference) {
    if (saving) return;
    if (value === language) {
      toggle('language');
      return;
    }
    setSaving('language');
    setError(null);
    try {
      const saved = await saveLanguage(value);
      if (!saved) setError('settings.languageSaveError');
      else {
        setExpandedSection(null);
        // Said in the language just chosen.
        setToast({ id: Date.now(), text: translate(value, 'settings.languageSaved') });
      }
    } catch {
      setError('settings.languageSaveError');
    } finally {
      setSaving(null);
    }
  }

  const appearanceLabel = t(`settings.${preference}`);
  const languageLabel = LANGUAGE_OPTIONS.find((option) => option.id === language)?.label ?? LANGUAGE_OPTIONS[0].label;

  return (
    <View style={styles.fill}>
    <Screen>
      <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('common.backToProfile')} style={styles.back}>
        <Ionicons name="arrow-back" size={22} color={tokens.screenText} />
      </Pressable>
      <Text style={[styles.title, { color: tokens.screenText }]}>{t('settings.title')}</Text>

      <LinearGradient testID="settings-about" colors={colors.brandGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.about}>
        <View style={styles.logoTile}>
          <Image source={require('../assets/brand/unifyd-logo-mark.png')} style={styles.logo} resizeMode="contain" accessibilityIgnoresInvertColors />
        </View>
        <View style={styles.aboutCopy}>
          <Text style={styles.aboutName}>Unifyd</Text>
          <Text style={styles.aboutLine}>{t('settings.version', { version: appVersion })}</Text>
          <Text style={styles.aboutLine}>{t('settings.aboutLine')}</Text>
        </View>
      </LinearGradient>

      <Section title={t('settings.preferences')}>
        {/* Hidden while the app is Light only (APPEARANCE_CHOICE, 2026-12 colour revamp). */}
        {APPEARANCE_CHOICE && <Choice
          icon="contrast-outline" accent={profileAccents.settings} title={t('settings.appearance')} value={appearanceLabel}
          expanded={expandedSection === 'appearance'} saving={saving === 'appearance'} disabled={saving !== null} onToggle={() => toggle('appearance')}
          options={appearanceOptions.map((option) => ({ id: option, label: t(`settings.${option}`), description: t(`settings.${option}Description`) }))}
          selected={preference} onChoose={(id) => { void chooseAppearance(id as ThemePreference); }} />}
        <Choice
          icon="language-outline" accent={profileAccents.language} title={t('language.label')} value={languageLabel} last
          expanded={expandedSection === 'language'} saving={saving === 'language'} disabled={saving !== null} onToggle={() => toggle('language')}
          options={LANGUAGE_OPTIONS.map((option) => ({ id: option.id, label: option.label }))}
          selected={language} onChoose={(id) => { void chooseLanguage(id as LanguagePreference); }} />
      </Section>
      {error && <View style={styles.status}><Ionicons name="alert-circle" size={18} color={tokens.errorText} /><Text style={[styles.statusText, { color: tokens.errorText }]} accessibilityRole="alert">{t(error)}</Text></View>}

      <Section title={t('settings.help')}>
        <LinkRow testID="settings-welcome-tour" icon="sparkles-outline" accent={profileAccents.tour} label={t('welcome.settingsRow')} onPress={() => router.push('/welcome')} last />
      </Section>

      <Section title={t('legal.section')}>
        <LinkRow icon="shield-checkmark-outline" accent={profileAccents.legal} label={t('legal.privacyTitle')} onPress={() => router.push('/privacy-policy')} />
        <LinkRow icon="document-text-outline" accent={profileAccents.programme} label={t('legal.termsTitle')} onPress={() => router.push('/terms-of-use')} last />
      </Section>
    </Screen>
    <FinanceToast testID="settings-toast" toast={toast} onDone={() => setToast(null)} />
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const { tokens } = useAppearance();
  return <View style={styles.section}>
    <Text accessibilityRole="header" style={[styles.sectionTitle, { color: tokens.mutedText }]}>{title}</Text>
    <View style={[styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>{children}</View>
  </View>;
}

function Tile({ icon, accent }: { icon: IconName; accent: string }) {
  return <View style={[styles.tile, { backgroundColor: `${accent}1A` }]}><Ionicons name={icon} size={19} color={accent} /></View>;
}

function LinkRow({ icon, accent, label, onPress, last = false, testID }: { icon: IconName; accent: string; label: string; onPress: () => void; last?: boolean; testID?: string }) {
  const { tokens } = useAppearance();
  return <Pressable testID={testID} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
    style={({ pressed }) => [styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: tokens.border }, pressed && styles.pressed]}>
    <Tile icon={icon} accent={accent} />
    <Text style={[styles.rowLabel, { color: tokens.cardText }]}>{label}</Text>
    <Ionicons name="chevron-forward" size={18} color={tokens.cardMutedText} />
  </Pressable>;
}

/** A row that opens in place to a list of choices; the current one is ticked. */
function Choice({ icon, accent, title, value, expanded, saving, disabled, onToggle, options, selected, onChoose, last = false }: {
  icon: IconName; accent: string; title: string; value: string; expanded: boolean; saving: boolean; disabled: boolean; onToggle: () => void;
  options: readonly { id: string; label: string; description?: string }[]; selected: string; onChoose: (id: string) => void; last?: boolean;
}) {
  const { tokens } = useAppearance();
  return <View style={!last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: tokens.border }}>
    <Pressable onPress={onToggle} disabled={disabled} accessibilityRole="button" accessibilityLabel={`${title}: ${value}`}
      accessibilityState={{ expanded, disabled }} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <Tile icon={icon} accent={accent} />
      <Text style={[styles.rowLabel, { color: tokens.cardText }]}>{title}</Text>
      <Text style={[styles.rowValue, { color: tokens.cardMutedText }]} numberOfLines={1}>{value}</Text>
      {saving ? <ActivityIndicator color={accent} /> : <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={tokens.cardMutedText} />}
    </Pressable>
    {expanded && <View style={styles.options}>
      {options.map((option) => {
        const on = option.id === selected;
        return <Pressable key={option.id} onPress={() => onChoose(option.id)} disabled={disabled} accessibilityRole="radio" accessibilityState={{ selected: on, disabled }}
          style={({ pressed }) => [styles.option, { backgroundColor: on ? `${accent}14` : tokens.cardElevated, borderColor: on ? accent : 'transparent' }, pressed && styles.pressed]}>
          <View style={styles.optionCopy}>
            <Text style={[styles.optionLabel, { color: tokens.cardText }]}>{option.label}</Text>
            {option.description && <Text style={[styles.optionDescription, { color: tokens.cardMutedText }]}>{option.description}</Text>}
          </View>
          <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={on ? accent : tokens.subtleText} />
        </Pressable>;
      })}
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -spacing.space3, marginBottom: spacing.space3 },
  title: { ...typography.screenTitle, marginBottom: spacing.space4 },
  about: { flexDirection: 'row', alignItems: 'center', gap: spacing.space4, borderRadius: radius.radiusLg, padding: spacing.space4 },
  logoTile: { width: 52, height: 52, borderRadius: radius.radiusMd, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.2)' },
  logo: { width: 22, height: 32, tintColor: colors.white },
  aboutCopy: { flex: 1, gap: 2 },
  aboutName: { ...typography.sectionTitle, color: colors.white },
  aboutLine: { ...typography.label, color: 'rgba(255,255,255,0.86)' },
  section: { marginTop: spacing.space5, gap: spacing.space2 },
  sectionTitle: { ...typography.label, fontWeight: '600', marginLeft: spacing.space1 },
  card: { borderRadius: radius.radiusLg, borderWidth: 1, paddingHorizontal: spacing.space4 },
  row: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: spacing.space3, paddingVertical: spacing.space3 },
  pressed: { opacity: 0.7 },
  tile: { width: 36, height: 36, borderRadius: radius.radiusSm, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { ...typography.body, fontWeight: '500', flex: 1 },
  rowValue: { ...typography.label, maxWidth: '45%' },
  options: { gap: spacing.space2, paddingBottom: spacing.space4 },
  option: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing.space3, paddingHorizontal: spacing.space4, paddingVertical: spacing.space3, borderRadius: radius.radiusMd, borderWidth: 1.5 },
  optionCopy: { flex: 1, gap: 2 },
  optionLabel: { ...typography.body, fontWeight: '600' },
  optionDescription: { ...typography.label },
  status: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2, marginTop: spacing.space3, marginLeft: spacing.space1 },
  statusText: { ...typography.label, flex: 1 },
});
