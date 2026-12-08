import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/AppText';
import { dayKey, dayShortKey } from '@/components/timetable/ClassFields';
import { courseColour } from '@/components/timetable/WeekGrid';
import { radius, spacing, typography } from '@/constants/theme';
import { shortTime, sortEntries } from '@/lib/timetable';
import type { TimetableEntry } from '@/lib/timetable';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

/** The days the Day view offers: Monday to Friday, plus a weekend day only when it has classes. */
export const listDays = (entries: readonly TimetableEntry[]) => [1, 2, 3, 4, 5, ...[6, 7].filter((day) => entries.some((entry) => entry.day_of_week === day))];

/**
 * The Day view (2026-12-06, owner request: the week grid felt cramped on a phone): day pills (a dot marks days with
 * classes), then the chosen day's classes as cards with the time, course code, name and room on their own lines,
 * in the course's colour. Clashing classes get a red edge and an alert icon, so meaning never rests on colour alone.
 */
export function DayList({ entries, clashing, day, onDay, onOpen }: {
  entries: readonly TimetableEntry[]; clashing: ReadonlySet<string>; day: number; onDay: (day: number) => void; onOpen: (entry: TimetableEntry) => void;
}) {
  const { mode, tokens } = useAppearance();
  const { t } = useI18n();
  const days = listDays(entries);
  const classes = sortEntries(entries.filter((entry) => entry.day_of_week === day));
  return <View style={styles.wrap}>
    <View style={styles.pills} accessibilityRole="tablist">
      {days.map((option) => {
        const selected = option === day;
        const count = entries.filter((entry) => entry.day_of_week === option).length;
        return <Pressable key={option} testID={`timetable-day-${option}`} accessibilityRole="tab" accessibilityState={{ selected }} aria-selected={selected}
          accessibilityLabel={`${t(dayKey(option))}, ${count}`} onPress={() => onDay(option)}
          style={({ pressed }) => [styles.pill, { backgroundColor: selected ? tokens.brandBlue : tokens.cardBackground, borderColor: selected ? tokens.brandBlue : tokens.border }, pressed && styles.pressed]}>
          <Text style={[styles.pillText, { color: selected ? '#FFFFFF' : tokens.cardText }]}>{t(dayShortKey(option))}</Text>
          <View style={[styles.dot, { backgroundColor: count ? (selected ? '#FFFFFF' : tokens.brandBlue) : 'transparent' }]} />
        </Pressable>;
      })}
    </View>
    {classes.length === 0
      ? <View testID="timetable-day-empty" style={[styles.empty, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
          <Ionicons name="sunny-outline" size={22} color={tokens.cardMutedText} />
          <Text style={[styles.emptyText, { color: tokens.cardMutedText }]}>{t('timetable.noClassesDay', { day: t(dayKey(day)) })}</Text>
        </View>
      : classes.map((entry) => {
        const colour = courseColour(entry, mode);
        const clash = clashing.has(entry.id);
        const time = `${shortTime(entry.start_time)}–${shortTime(entry.end_time)}`;
        const place = [entry.location, entry.section_label].filter(Boolean).join(' · ');
        return <Pressable key={entry.id} testID="timetable-day-class" accessibilityRole="button" accessibilityLabel={t('timetable.openEntry', { name: entry.course_name, day: t(dayKey(day)), time })} onPress={() => onOpen(entry)}
          style={({ pressed }) => [styles.card, { backgroundColor: tokens.cardBackground, borderColor: clash ? tokens.cardErrorText : tokens.border }, pressed && styles.pressed]}>
          <View style={[styles.edge, { backgroundColor: clash ? tokens.cardErrorText : colour.edge }]} />
          <View style={styles.timeCol}>
            <Text style={[styles.time, { color: tokens.cardText }]}>{shortTime(entry.start_time)}</Text>
            <Text style={[styles.timeEnd, { color: tokens.cardMutedText }]}>{shortTime(entry.end_time)}</Text>
          </View>
          <View style={styles.copy}>
            {entry.course_code && <Text style={[styles.code, { color: colour.edge }]}>{entry.course_code}</Text>}
            <Text style={[styles.name, { color: tokens.cardText }]} numberOfLines={2}>{entry.course_name}</Text>
            {place ? <View style={styles.placeRow}><Ionicons name="location-outline" size={14} color={tokens.cardMutedText} /><Text style={[styles.place, { color: tokens.cardMutedText }]} numberOfLines={1}>{place}</Text></View> : null}
          </View>
          {clash ? <Ionicons name="alert-circle" size={20} color={tokens.cardErrorText} /> : <Ionicons name="chevron-forward" size={18} color={tokens.cardMutedText} />}
        </Pressable>;
      })}
  </View>;
}

const styles = StyleSheet.create({
  // 16 between cards (was 12; owner request 2026-12-07: the Day view felt tight).
  wrap: { gap: spacing.space4 },
  pills: { flexDirection: 'row', gap: spacing.space2 },
  pill: { flex: 1, minHeight: 52, borderWidth: 1, borderRadius: radius.radiusMd, alignItems: 'center', justifyContent: 'center', gap: 4 },
  pillText: { ...typography.label, fontWeight: '700' },
  dot: { width: 6, height: 6, borderRadius: 3 },
  empty: { borderWidth: 1, borderRadius: radius.radiusLg, padding: spacing.space5, alignItems: 'center', gap: spacing.space2 },
  emptyText: { ...typography.body, textAlign: 'center' },
  card: { borderWidth: 1, borderRadius: radius.radiusMd, flexDirection: 'row', alignItems: 'center', gap: spacing.space4, paddingVertical: spacing.space5, paddingRight: spacing.space4, paddingLeft: spacing.space4 + 4, overflow: 'hidden', minHeight: 84 },
  edge: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4 },
  timeCol: { width: 48 },
  time: { ...typography.body, fontWeight: '700' },
  timeEnd: { ...typography.label, fontWeight: '500' },
  copy: { flex: 1, gap: spacing.space1 },
  code: { ...typography.label, fontWeight: '800', letterSpacing: 0.3 },
  name: { ...typography.body, fontWeight: '600' },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  place: { ...typography.label, fontWeight: '500', flex: 1 },
  pressed: { opacity: 0.85 },
});
