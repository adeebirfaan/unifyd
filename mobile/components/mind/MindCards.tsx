import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { buttonColors, buttonStyle } from '@/components/AppButton';
import { Text } from '@/components/AppText';

import { STANDARD_DECK_CARD_HEIGHT } from '@/components/home/InsightDeck';
import { MOOD_ICONS, MOOD_POOFS, STRESS_SHADES_ON_DARK, stressShade } from '@/components/mind/levelIcons';
import type { TranslationKey } from '@/constants/i18n';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { moodLabelKey, stressLabelKey } from '@/lib/moodEntries';
import type { Direction, MoodTrend, TrendEntry } from '@/lib/moodTrends';
import { suggestionKeys } from '@/lib/moodTrends';
import { daysCheckedIn, levelFromAverage, weekdayNumber } from '@/lib/wellbeingOverview';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

type IconName = ComponentProps<typeof Ionicons>['name'];
export type TrendLoad = { state: 'loading' } | { state: 'error' } | { state: 'ready'; trend: MoodTrend };

// On the brand gradient everything is white, as on the Wallet and Studies main cards. The back cards sit on blue
// shades (InsightDeck `surface='shade'`), where `tokens` are already white-on-blue.
const onBlue = { text: colors.white, muted: 'rgba(255,255,255,0.85)', tile: 'rgba(255,255,255,0.18)' };
const moodKeys = { higher: 'mind.moodHigher', lower: 'mind.moodLower', similar: 'mind.moodSimilar' } as const satisfies Record<Direction, TranslationKey>;
const stressKeys = { higher: 'mind.stressHigher', lower: 'mind.stressLower', similar: 'mind.stressSimilar' } as const satisfies Record<Direction, TranslationKey>;
const BAR_HEIGHT = 112; // fills the shared 296 pt card without an empty band above the chart
// Stress is drawn in amber so it reads as a different thing from the white mood faces (owner request 2026-12-08: the
// chart was confusing). Since 2026-12-09 the bar also deepens from pale yellow to orange as stress rises, so a heavy
// day stands out at a glance; the height still carries the value.

function Eyebrow({ icon, children, onHero = false }: { icon: IconName; children: string; onHero?: boolean }) {
  const { tokens } = useAppearance();
  const color = onHero ? onBlue.text : tokens.cardText;
  return <View style={styles.eyebrowRow}><Ionicons name={icon} size={16} color={color} /><Text style={[styles.eyebrow, { color }]}>{children}</Text></View>;
}

function Loading({ onHero = false }: { onHero?: boolean }) {
  const { tokens } = useAppearance();
  const { t } = useI18n();
  return <View style={styles.status}><ActivityIndicator color={onHero ? onBlue.text : tokens.cardText} /><Text style={[styles.body, { color: onHero ? onBlue.muted : tokens.cardMutedText }]}>{t('mind.trendLoading')}</Text></View>;
}

function Failed({ onRetry, onHero = false }: { onRetry: () => void; onHero?: boolean }) {
  const { tokens } = useAppearance();
  const { t } = useI18n();
  return <View style={styles.status}>
    <Text accessibilityRole="alert" style={[styles.body, { color: onHero ? onBlue.text : tokens.cardText }]}>{t('mind.trendError')}</Text>
    <Pressable accessibilityRole="button" onPress={onRetry} style={styles.retry}><Text style={[styles.retryText, { color: onHero ? onBlue.text : tokens.cardText }]}>{t('mind.retry')}</Text></Pressable>
  </View>;
}

/**
 * Card 1, on the brand gradient (Wellbeing polish 2026-12-07): the week's mood as the student's own level word with
 * Poof wearing that mood (2026-12-23; mood only, stress stays a chip), stress as a word, and how often they checked
 * in. The averages are read aloud, not shown (owner rule: few, simple words). The hint names the cards behind it.
 */
export function WeekDeckCard({ load, onRetry, hint }: { load: TrendLoad; onRetry: () => void; hint?: ReactNode }) {
  const { language, t } = useI18n();
  // On a very narrow phone the chips drop their icons, so both stay on one line and the card keeps the shared height.
  const chipIcons = useWindowDimensions().width >= 360;
  const eyebrow = <Eyebrow icon="happy-outline" onHero>{t('mind.weekEyebrow')}</Eyebrow>;
  if (load.state === 'loading') return <View style={styles.card}>{eyebrow}<Loading onHero />{hint}</View>;
  if (load.state === 'error') return <View style={styles.card}>{eyebrow}<Failed onHero onRetry={onRetry} />{hint}</View>;
  const { trend } = load;
  if (!trend.count || trend.mood === null || trend.stress === null) return <View testID="mind-week" style={styles.card}>
    {eyebrow}
    <View style={styles.block}>
      <Text style={[styles.headline, { color: onBlue.text }]}>{t('mind.weekEmpty')}</Text>
      <Text style={[styles.body, { color: onBlue.muted }]}>{t('mind.weekEmptyBody')}</Text>
    </View>
    {hint}
  </View>;
  const score = (value: number) => new Intl.NumberFormat(language === 'ms' ? 'ms-MY' : 'en-MY', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value);
  const moodLevel = levelFromAverage(trend.mood);
  const stressLevel = levelFromAverage(trend.stress);
  const moodWord = t(moodLabelKey(moodLevel));
  const stressWord = t(stressLabelKey(stressLevel));
  const days = daysCheckedIn(trend);
  const checkIns = t(trend.count === 1 ? 'mind.oneCheckIn' : 'mind.manyCheckIns', { count: trend.count });
  const comparison = trend.comparison
    ? trend.comparison.mood === 'similar' && trend.comparison.stress === 'similar'
      ? t('mind.averagesSimilar') : `${t(moodKeys[trend.comparison.mood])} ${t(stressKeys[trend.comparison.stress])}`
    : null;
  return <View testID="mind-week" style={styles.card}>
    {eyebrow}
    <View testID="mind-week-summary" accessible accessibilityLabel={t('mind.weekA11y', { moodWord, mood: score(trend.mood), stressWord, stress: score(trend.stress), checkIns, days })} style={styles.weekMain}>
      <View style={styles.flex}>
        <Text style={[styles.small, { color: onBlue.muted }]}>{t('mind.weekMoodLabel')}</Text>
        <Text testID="mind-week-mood" numberOfLines={1} adjustsFontSizeToFit style={[styles.moodWord, { color: onBlue.text }]}>{moodWord}</Text>
      </View>
      <View style={styles.poofRoom}><Image testID={`mind-week-poof-${moodLevel}`} source={MOOD_POOFS[moodLevel - 1]} fadeDuration={0} resizeMode="contain" style={styles.poof} accessibilityIgnoresInvertColors /></View>
    </View>
    <View style={styles.chips} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View testID="mind-week-stress" style={[styles.chip, { backgroundColor: onBlue.tile }]}>{chipIcons && <Ionicons name="pulse-outline" size={14} color={onBlue.text} />}<Text style={[styles.chipText, { color: onBlue.text }]}>{t('mind.stressIs', { level: stressWord })}</Text></View>
      <View testID="mind-week-count" style={[styles.chip, { backgroundColor: onBlue.tile }]}>{chipIcons && <Ionicons name="checkmark-done-outline" size={14} color={onBlue.text} />}<Text style={[styles.chipText, { color: onBlue.text }]}>{t('mind.daysOfSeven', { count: days })}</Text></View>
    </View>
    {comparison ? <Text testID="mind-week-comparison" style={[styles.small, { color: onBlue.text }]}>{comparison}</Text> : null}
    {hint}
  </View>;
}

/** Card 2, on Navy: the last seven days, one column each: the day's mood face, a stress bar, and the weekday. */
export function DailyDeckCard({ load, onRetry }: { load: TrendLoad; onRetry: () => void }) {
  const { tokens } = useAppearance();
  const { language, t } = useI18n();
  const eyebrow = <Eyebrow icon="calendar-outline">{t('mind.dailyEyebrow')}</Eyebrow>;
  if (load.state === 'loading') return <View style={styles.card}>{eyebrow}<Loading /></View>;
  if (load.state === 'error') return <View style={styles.card}>{eyebrow}<Failed onRetry={onRetry} /></View>;
  if (!load.trend.count) return <View testID="mind-daily" style={styles.card}>
    {eyebrow}<Text style={[styles.headline, { color: tokens.cardText }]}>{t('mind.weekEmpty')}</Text><View />
  </View>;
  const locale = language === 'ms' ? 'ms-MY' : 'en-MY';
  const formatScore = (value: number) => new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value);
  const formatDay = (value: Date) => new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'short' }).format(value);
  const last = load.trend.days.length - 1;
  return <View testID="mind-daily" style={styles.card}>
    <View style={styles.dailyTop}>{eyebrow}
      <View testID="mind-daily-legend" style={styles.legend}>
        <View style={styles.legendItem}><Ionicons name="happy-outline" size={14} color={tokens.cardText} /><Text style={[styles.small, { color: tokens.cardMutedText }]}>{t('mind.legendMood')}</Text></View>
        <View style={styles.legendItem}><View style={styles.ramp}>{[0, 2, 4].map((level) => <View key={level} style={[styles.rampBar, { height: 6 + level * 2, backgroundColor: STRESS_SHADES_ON_DARK[level] }]} />)}</View><Text style={[styles.small, { color: tokens.cardMutedText }]}>{t('mind.legendStress')}</Text></View>
      </View>
    </View>
    <View style={styles.week} accessibilityLabel={t('mind.trendChart')}>
      {load.trend.days.map((day, index) => {
        const date = formatDay(day.date);
        const today = index === last;
        return <View key={day.date.getTime()} testID={`mind-trend-day-${index}`} style={styles.weekDay} accessible accessibilityRole="text" accessibilityLabel={day.count
          ? t('mind.trendDay', { date, mood: formatScore(day.mood!), stress: formatScore(day.stress!) })
          : t('mind.trendMissing', { date })}>
          <View style={styles.dayFace}>{day.count
            ? <Ionicons name={MOOD_ICONS[levelFromAverage(day.mood!) - 1]} size={24} color={tokens.cardText} />
            : <View style={[styles.emptyDot, { backgroundColor: tokens.cardElevated }]} />}</View>
          <View style={[styles.barTrack, { backgroundColor: tokens.cardElevated }]}>
            {day.count > 0 && <View style={[styles.barFill, { height: Math.round((day.stress! / 5) * BAR_HEIGHT), backgroundColor: stressShade(day.stress!, true) }]} />}
          </View>
          <Text style={[styles.dayLabel, { color: today ? tokens.cardText : tokens.cardMutedText, fontWeight: today ? '700' : '400' }]}>{t(`timetable.dayShort${weekdayNumber(day.date)}` as TranslationKey).slice(0, 1)}</Text>
          {/* When a day has several check-ins its face and bar are their average; the count shows it. */}
          <Text style={[styles.dayCount, { color: tokens.cardMutedText }]}>{day.count > 1 ? `×${day.count}` : ''}</Text>
          <View style={[styles.todayMark, { backgroundColor: today ? tokens.cardText : 'transparent' }]} />
        </View>;
      })}
    </View>
  </View>;
}

/** Card 3, on Indigo: up to two general ideas from the latest check-in (SDD §7.5 step 7), a Breathe button, and the disclaimer (SRS-FR-610). */
export function IdeasDeckCard({ latest, onBreathe }: { latest: Pick<TrendEntry, 'mood_level' | 'stress_level'> | null; onBreathe: () => void }) {
  const { tokens } = useAppearance();
  const { t } = useI18n();
  return <View testID="mind-for-you-card" style={styles.card}>
    <Eyebrow icon="sparkles-outline">{t('mind.ideasEyebrow')}</Eyebrow>
    <View style={styles.ideas}>
      {suggestionKeys(latest).map((key) => <View key={key} style={[styles.idea, { backgroundColor: tokens.cardElevated }]}>
        <Ionicons name="checkmark-circle-outline" size={18} color={tokens.cardText} />
        <Text style={[styles.body, { color: tokens.cardText }]}>{t(key)}</Text>
      </View>)}
    </View>
    <View style={styles.ideasFoot}>
      <Pressable testID="mind-ideas-breathe" accessibilityRole="button" accessibilityLabel={t('wellbeing.breathe.title')} onPress={onBreathe}
        style={({ pressed }) => [styles.breathe, buttonStyle('onColor', tokens), pressed && styles.pressed]}>
        <Ionicons name="leaf-outline" size={16} color={buttonColors('onColor', tokens).text} />
        <Text style={[styles.breatheText, { color: buttonColors('onColor', tokens).text }]}>{t('wellbeing.tile.breathe')}</Text>
      </Pressable>
      <Text style={[styles.small, styles.flex, { color: tokens.cardMutedText }]}>{t('mind.ideaDisclaimer')}</Text>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  // Every card fills the deck's standard height and spreads its parts, as on Finance and Studies.
  card: { padding: spacing.space4, gap: spacing.space2, minHeight: STANDARD_DECK_CARD_HEIGHT, justifyContent: 'space-between' },
  flex: { flex: 1, minWidth: 0 }, block: { gap: spacing.space1 },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2 },
  eyebrow: { ...typography.label, fontWeight: '700', letterSpacing: 1.2 },
  headline: { ...typography.sectionTitle, lineHeight: 25 },
  body: { ...typography.body, lineHeight: 22, flexShrink: 1 },
  small: { ...typography.label, lineHeight: 18 },
  status: { flex: 1, minHeight: 96, justifyContent: 'center', alignItems: 'flex-start', gap: spacing.space2 },
  retry: { minHeight: 44, justifyContent: 'center' }, retryText: { ...typography.body, fontWeight: '700' },
  weekMain: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2 },
  // Full-figure Poof on the right (owner request 2026-12-23), rising a little beside the eyebrow so the card stays
  // the same height. Fixed points: a percentage width with an aspect ratio sized him wrongly on phone and web.
  poofRoom: { width: 104, height: 84 },
  poof: { position: 'absolute', right: 0, bottom: 0, width: 104, height: 97 },
  moodWord: { ...typography.display },
  chips: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.space2, rowGap: spacing.space1 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: radius.radiusFull, paddingHorizontal: spacing.space3, paddingVertical: 6 },
  chipText: { ...typography.label, fontWeight: '600' },
  dailyTop: { gap: spacing.space1 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.space4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.space1 },
  ramp: { flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 14 },
  rampBar: { width: 4, borderRadius: radius.radiusFull },
  dayCount: { fontSize: 11, lineHeight: 12, height: 12, marginTop: -4 },
  week: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  weekDay: { flex: 1, alignItems: 'center', gap: spacing.space2 },
  dayFace: { height: 26, alignItems: 'center', justifyContent: 'center' },
  emptyDot: { width: 8, height: 8, borderRadius: 4 },
  barTrack: { width: 10, height: BAR_HEIGHT, borderRadius: radius.radiusFull, justifyContent: 'flex-end', overflow: 'hidden' },
  barFill: { width: 10, borderRadius: radius.radiusFull },
  dayLabel: { ...typography.label },
  todayMark: { width: 4, height: 4, borderRadius: 2, marginTop: -4 },
  ideas: { gap: spacing.space2 },
  idea: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.space3, borderRadius: radius.radiusMd, paddingHorizontal: spacing.space3, paddingVertical: spacing.space3 },
  ideasFoot: { flexDirection: 'row', alignItems: 'center', gap: spacing.space3 },
  breathe: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.space2, paddingHorizontal: spacing.space4 },
  breatheText: { ...typography.label, fontWeight: '700' },
  pressed: { opacity: 0.8 },
});
