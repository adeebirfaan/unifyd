import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { Text } from '@/components/AppText';

import { STRESS_SHADES, STRESS_SHADES_ON_DARK, stressLine, stressShade } from '@/components/mind/levelIcons';
import { radius, spacing } from '@/constants/theme';
import type { MoodTrend } from '@/lib/moodTrends';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

const MAX_BAR_HEIGHT = 80;
const LINE_HEIGHT = 112;
const PAD = 6;
type Day = MoodTrend['days'][number];

/**
 * The History trends chart. Seven days show one pair of bars per day: mood in blue, stress in amber that deepens with
 * the level. Thirty days of bar pairs were too thin to read, so they show two lines on the same 1 to 5 scale instead
 * (owner decision 2026-12-09): mood solid blue, stress dashed amber (the dash keeps them apart without colour). A day
 * with no check-in breaks the line. A day with several check-ins shows their average.
 */
export function MoodChart({ trend }: { trend: MoodTrend }) {
  const { mode, tokens } = useAppearance();
  const { language, t } = useI18n();
  const dark = mode === 'dark';
  const locale = language === 'ms' ? 'ms-MY' : 'en-MY';
  const formatScore = (value: number) => new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value);
  const formatDay = (value: Date) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(value);
  const dayLabel = (day: Day) => {
    const date = formatDay(day.date);
    return day.count ? t('mind.trendDay', { date, mood: formatScore(day.mood!), stress: formatScore(day.stress!) }) : t('mind.trendMissing', { date });
  };
  const lines = trend.days.length > 7;
  const ramp = dark ? STRESS_SHADES_ON_DARK : STRESS_SHADES;
  const muted = [styles.legendText, { color: tokens.cardMutedText }];
  return <View>
    <View testID="mind-chart-legend" style={styles.legend}>
      {lines ? <>
        <View style={styles.legendItem}><LineKey colour={tokens.brandBlue} /><Text style={muted}>{t('mind.legendMoodLine')}</Text></View>
        <View style={styles.legendItem}><LineKey colour={stressLine(dark)} dashed /><Text style={muted}>{t('mind.legendStressLine')}</Text></View>
      </> : <>
        <View style={styles.legendItem}><View style={[styles.swatch, { backgroundColor: tokens.brandBlue }]} /><Text style={muted}>{t('mind.legendMoodBar')}</Text></View>
        <View style={styles.legendItem}><View style={styles.ramp}>{[0, 2, 4].map((level) => <View key={level} style={[styles.rampBar, { height: 6 + level, backgroundColor: ramp[level] }]} />)}</View><Text style={muted}>{t('mind.legendStress')}</Text></View>
      </>}
    </View>
    {lines ? <TrendLines days={trend.days} dark={dark} label={dayLabel} formatDay={formatDay} />
      : <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chart} accessibilityLabel={t('mind.trendChart')}>
        {trend.days.map((day, index) => <View key={day.date.getTime()} testID={`mind-trend-day-${index}`} style={styles.day} accessible accessibilityRole="text" accessibilityLabel={dayLabel(day)}>
          <View style={styles.bars}>{day.count > 0 && <>
            <View style={[styles.moodBar, { height: Math.round(day.mood! / 5 * MAX_BAR_HEIGHT), backgroundColor: tokens.brandBlue }]} />
            <View style={[styles.stressBar, { height: Math.round(day.stress! / 5 * MAX_BAR_HEIGHT), backgroundColor: stressShade(day.stress!, dark) }]} />
          </>}</View>
          <Text style={[styles.dayLabel, { color: tokens.cardMutedText }]}>{formatDay(day.date)}</Text>
        </View>)}
      </ScrollView>}
  </View>;
}

function LineKey({ colour, dashed = false }: { colour: string; dashed?: boolean }) {
  return <Svg width={18} height={10}><Line x1={1} y1={5} x2={17} y2={5} stroke={colour} strokeWidth={2.5} strokeLinecap="round" strokeDasharray={dashed ? '4 3' : undefined} /></Svg>;
}

/** The SVG path for one measure, with a fresh `M` after each day without a check-in. */
function linePath(points: ({ x: number; y: number } | null)[]) {
  let path = '';
  let open = false;
  for (const point of points) {
    if (!point) { open = false; continue; }
    path += `${open ? 'L' : 'M'}${point.x.toFixed(1)},${point.y.toFixed(1)}`;
    open = true;
  }
  return path;
}

function TrendLines({ days, dark, label, formatDay }: { days: Day[]; dark: boolean; label: (day: Day) => string; formatDay: (value: Date) => string }) {
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const [width, setWidth] = useState(0);
  const step = days.length > 1 ? (width - PAD * 2) / (days.length - 1) : 0;
  const x = (index: number) => PAD + index * step;
  const y = (value: number) => PAD + ((5 - value) / 4) * (LINE_HEIGHT - PAD * 2);
  const mood = days.map((day, index) => (day.count ? { x: x(index), y: y(day.mood!) } : null));
  const stress = days.map((day, index) => (day.count ? { x: x(index), y: y(day.stress!) } : null));
  const ticks = [0, Math.floor((days.length - 1) / 2), days.length - 1];
  return <View testID="mind-trend-lines" accessibilityLabel={t('mind.trendChart')} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
    <View style={{ height: LINE_HEIGHT }}>
      {width > 0 && <Svg width={width} height={LINE_HEIGHT}>
        {[1, 3, 5].map((level) => <Line key={level} x1={0} x2={width} y1={y(level)} y2={y(level)} stroke={tokens.border} strokeWidth={1} />)}
        <Path d={linePath(mood)} stroke={tokens.brandBlue} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" fill="none" />
        <Path d={linePath(stress)} stroke={stressLine(dark)} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" strokeDasharray="6 4" fill="none" />
        {days.map((day, index) => day.count ? <Circle key={`m${index}`} cx={x(index)} cy={y(day.mood!)} r={3} fill={tokens.brandBlue} /> : null)}
        {days.map((day, index) => day.count ? <Circle key={`s${index}`} cx={x(index)} cy={y(day.stress!)} r={3.5} fill={stressShade(day.stress!, dark)} stroke={stressLine(dark)} strokeWidth={1} /> : null)}
      </Svg>}
      {/* An invisible strip per day, so a screen reader can read the days one by one and tests can find each day. */}
      {width > 0 && days.map((day, index) => <View key={day.date.getTime()} testID={`mind-trend-day-${index}`} accessible accessibilityRole="text" accessibilityLabel={label(day)}
        style={[styles.hit, { left: Math.max(0, x(index) - step / 2), width: Math.max(step, 1) }]} />)}
    </View>
    <View style={styles.ticks}>{ticks.map((index, position) => <Text key={position} style={[styles.dayLabel, { color: tokens.cardMutedText }]}>{formatDay(days[index].date)}</Text>)}</View>
  </View>;
}

const styles = StyleSheet.create({
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.space4, rowGap: spacing.space1, marginBottom: spacing.space2 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.space1 },
  swatch: { width: 10, height: 10, borderRadius: radius.radiusFull },
  ramp: { flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 10 },
  rampBar: { width: 3, borderRadius: radius.radiusFull },
  legendText: { fontSize: 12, lineHeight: 16 },
  chart: { alignItems: 'flex-end', gap: spacing.space1 },
  day: { width: 38, alignItems: 'center', gap: spacing.space2 },
  bars: { height: MAX_BAR_HEIGHT, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 3 },
  moodBar: { width: 9, borderRadius: radius.radiusFull }, stressBar: { width: 9, borderRadius: radius.radiusFull },
  dayLabel: { fontSize: 10, textAlign: 'center' },
  hit: { position: 'absolute', top: 0, bottom: 0 },
  ticks: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.space1 },
});
