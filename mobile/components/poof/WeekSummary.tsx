import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { buttonColors, buttonStyle } from '@/components/AppButton';
import { Text } from '@/components/AppText';

import type { TranslationKey } from '@/constants/i18n';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { loadDashboardFacts } from '@/lib/dashboardData';
import { requestInsightSummary } from '@/lib/insights';
import { quickWeekSummary, WEEK_SUMMARY_SECTIONS } from '@/lib/weekSummary';
import type { WeekSummarySection, WeekSummaryText } from '@/lib/weekSummary';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

type IconName = ComponentProps<typeof Ionicons>['name'];
const SECTION_ICONS: Record<WeekSummarySection, IconName> = {
  finance: 'wallet-outline', academic: 'school-outline', focus: 'timer-outline', wellness: 'heart-outline',
};

type State =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; source: 'ai' | 'quick'; text: WeekSummaryText };

/**
 * Module 8 summary (SRS §5.8): generated only when the student taps "Summarise my week". The validated AI text
 * comes from the server; any AI failure shows the rule-based quick summary built on the device instead.
 */
export function WeekSummary({ userId }: { userId: string }) {
  const { tokens } = useAppearance();
  const { language, t } = useI18n();
  const [state, setState] = useState<State>({ status: 'idle' });
  const request = useRef(0);
  // A request that finishes after the sheet closes is ignored.
  useEffect(() => () => { request.current++; }, []);

  async function summarise() {
    const id = ++request.current;
    setState({ status: 'loading' });
    const result = await requestInsightSummary(language);
    if (id !== request.current) return;
    let next: State;
    if (result.source === 'ai') next = { status: 'ready', source: 'ai', text: result.summary };
    else {
      try {
        next = { status: 'ready', source: 'quick', text: quickWeekSummary(await loadDashboardFacts(userId), t, language) };
      } catch {
        next = { status: 'error' };
      }
      if (id !== request.current) return;
    }
    setState(next);
    AccessibilityInfo.announceForAccessibility(next.status === 'ready' ? t(next.source === 'ai' ? 'poof.week.sourceAi' : 'poof.week.sourceQuick') : t('poof.week.error'));
  }

  const loading = state.status === 'loading';
  return (
    <View testID="poof-week-summary" style={[styles.card, { backgroundColor: tokens.cardElevated, borderColor: tokens.border }]}>
      <View style={styles.header}>
        <Ionicons name="calendar-outline" size={18} color={tokens.brandCyan} />
        <Text accessibilityRole="header" style={[styles.title, { color: tokens.cardText }]}>{t('poof.week.title')}</Text>
        {state.status === 'ready' && <Pressable testID="poof-week-refresh" accessibilityRole="button" accessibilityLabel={t('poof.week.refresh')} onPress={() => { void summarise(); }} hitSlop={8} style={styles.iconButton}>
          <Ionicons name="refresh" size={18} color={tokens.cardMutedText} />
        </Pressable>}
      </View>

      {state.status === 'idle' && <>
        <Text style={[styles.text, { color: tokens.cardMutedText }]}>{t('poof.week.intro')}</Text>
        <Pressable testID="poof-week-summarise" accessibilityRole="button" onPress={() => { void summarise(); }}
          style={({ pressed }) => [styles.primary, buttonStyle('primary', tokens), pressed && styles.pressed]}>
          <Ionicons name="sparkles" size={18} color={colors.white} />
          <Text style={[styles.primaryText, { color: colors.white }]}>{t('poof.week.action')}</Text>
        </Pressable>
      </>}

      {loading && <View testID="poof-week-loading" style={styles.row} accessibilityLiveRegion="polite">
        <ActivityIndicator color={tokens.brandCyan} />
        <Text style={[styles.text, { color: tokens.cardMutedText }]}>{t('poof.week.loading')}</Text>
      </View>}

      {state.status === 'error' && <View style={styles.errorBox}>
        <View style={styles.row}>
          <Ionicons name="cloud-offline-outline" size={18} color={tokens.cardMutedText} />
          <Text accessibilityRole="alert" style={[styles.text, { color: tokens.cardText }]}>{t('poof.week.error')}</Text>
        </View>
        <Pressable testID="poof-week-retry" accessibilityRole="button" onPress={() => { void summarise(); }} style={({ pressed }) => [styles.retry, buttonStyle('secondary', tokens), styles.retryFit, pressed && styles.pressed]}>
          <Text style={[styles.retryText, { color: buttonColors('secondary', tokens).text }]}>{t('poof.retry')}</Text>
        </Pressable>
      </View>}

      {state.status === 'ready' && <>
        {/* The label says who wrote the text; colour is never the only signal. */}
        <View testID="poof-week-source" style={[styles.badge, { borderColor: state.source === 'ai' ? tokens.brandCyan : tokens.border }]}>
          <Ionicons name={state.source === 'ai' ? 'sparkles' : 'calculator-outline'} size={12} color={state.source === 'ai' ? tokens.brandCyan : tokens.cardMutedText} />
          <Text style={[styles.badgeText, { color: state.source === 'ai' ? tokens.brandCyan : tokens.cardMutedText }]}>
            {t(state.source === 'ai' ? 'poof.week.sourceAi' : 'poof.week.sourceQuick')}
          </Text>
        </View>
        {WEEK_SUMMARY_SECTIONS.map((section) => (
          <View key={section} testID={`poof-week-${section}`} style={styles.section}>
            <Ionicons name={SECTION_ICONS[section]} size={16} color={tokens.cardMutedText} style={styles.sectionIcon} />
            <View style={styles.sectionBody}>
              <Text style={[styles.sectionLabel, { color: tokens.cardMutedText }]}>{t(`poof.week.section.${section}` as TranslationKey)}</Text>
              <Text style={[styles.text, { color: tokens.cardText }]}>{state.text[section]}</Text>
            </View>
          </View>
        ))}
        {state.source === 'quick' && <Text style={[styles.note, { color: tokens.cardMutedText }]}>{t('poof.week.quickNote')}</Text>}
        <Text style={[styles.note, { color: tokens.cardMutedText }]}>{t('poof.week.note')}</Text>
      </>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.radiusLg, borderWidth: 1, padding: spacing.space4, gap: spacing.space3 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2, minHeight: 32 },
  title: { ...typography.label, fontSize: 14, letterSpacing: 1, textTransform: 'uppercase', flex: 1 },
  iconButton: { width: 44, height: 44, marginVertical: -6, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.space3 },
  text: { ...typography.body, fontSize: 15, lineHeight: 21, flexShrink: 1 },
  primary: { minHeight: 48, borderRadius: radius.radiusMd, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.space2 },
  primaryText: { ...typography.body, fontWeight: '700' },
  errorBox: { gap: spacing.space3 },
  retryFit: { minHeight: 44 },
  retry: { minHeight: 44, borderRadius: radius.radiusMd, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  retryText: { ...typography.body, fontWeight: '700' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', borderWidth: 1, borderRadius: radius.radiusFull, paddingHorizontal: spacing.space2, paddingVertical: 2 },
  badgeText: { ...typography.label, fontSize: 12 },
  section: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.space3 },
  sectionIcon: { marginTop: 2 },
  sectionBody: { flex: 1, gap: 2 },
  sectionLabel: { ...typography.label, fontSize: 12 },
  note: { ...typography.label, fontWeight: '400', fontSize: 12, lineHeight: 17 },
  pressed: { opacity: 0.75 },
});
