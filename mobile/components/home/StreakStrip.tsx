import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/AppText';
import { colors, radius, spacing, typography } from '@/constants/theme';
import type { CurrentStreak, StreakDay } from '@/lib/streaks';
import { useI18n } from '@/providers/LanguageProvider';

/** The flame's warm amber: a fun accent on the blue band and the streak screen, never used for status. */
export const FLAME = '#FDB022';

/**
 * Home's streak strip (2026-12-06), inside the blue band under the greeting: a flame, the streak, a gentle line,
 * and this Monday–Sunday week as circles (filled with a tick when that day counts). Tapping opens `/streak`.
 * A missed day is only an empty circle; nothing ever says a streak was lost.
 */
export function StreakStrip({ streak, week, onPress }: { streak: CurrentStreak; week: StreakDay[]; onPress: () => void }) {
  const { t } = useI18n();
  const letters = t('streak.weekdays').split(',');
  const title = streak.days === 0 ? t('streak.start') : streak.days === 1 ? t('streak.countOne') : t('streak.countMany', { count: streak.days });
  const hint = streak.days === 0 ? null : streak.includesToday ? t('streak.doneToday') : t('streak.keepGoing');
  const activeThisWeek = week.filter((day) => day.active).length;
  return (
    <Pressable testID="home-streak" accessibilityRole="button" accessibilityLabel={t('streak.stripLabel', { streak: title, active: activeThisWeek })}
      onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View style={styles.top}>
        <Ionicons name="flame" size={26} color={FLAME} />
        <View style={styles.copy}>
          <Text style={styles.title}>{title}</Text>
          {hint && <Text style={styles.hint} numberOfLines={1}>{hint}</Text>}
        </View>
        <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.8)" />
      </View>
      <View style={styles.week} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {week.map((day, index) => (
          <View key={day.date} testID={`home-streak-day-${index}`} style={styles.day}>
            <Text style={[styles.letter, day.isToday && styles.letterToday]}>{letters[index]}</Text>
            <View style={[styles.circle, day.active ? styles.circleActive : day.future ? styles.circleFuture : styles.circleEmpty, day.isToday && !day.active && styles.circleToday]}>
              {day.active && <Ionicons name="checkmark" size={16} color={colors.brandBlue} />}
            </View>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.radiusMd, backgroundColor: 'rgba(255,255,255,0.14)', padding: spacing.space4, gap: spacing.space3 },
  pressed: { opacity: 0.85 },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.space3 },
  copy: { flex: 1, gap: 2 },
  title: { ...typography.body, fontWeight: '700', color: colors.white },
  hint: { ...typography.label, color: 'rgba(255,255,255,0.82)' },
  week: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { alignItems: 'center', gap: spacing.space1, minWidth: 32 },
  letter: { ...typography.label, fontSize: 12, color: 'rgba(255,255,255,0.75)' },
  letterToday: { color: colors.white, fontWeight: '700' },
  circle: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  circleActive: { backgroundColor: colors.white },
  circleEmpty: { borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.45)' },
  circleFuture: { borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.2)' },
  circleToday: { borderColor: colors.white, borderWidth: 2 },
});

export const STREAK_CHIP_HEIGHT = 32;

/**
 * The folded streak (2026-12-06): a small pill under the greeting with the flame and the count, shown while Home's
 * sheet covers the strip. Tapping it opens the strip.
 */
export function StreakChip({ days, onPress, testID = 'home-streak-chip' }: { days: number; onPress: () => void; testID?: string }) {
  const { t } = useI18n();
  const title = days === 0 ? t('streak.start') : days === 1 ? t('streak.countOne') : t('streak.countMany', { count: days });
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={t('streak.chipLabel', { streak: title })}
      hitSlop={6} onPress={onPress} style={({ pressed }) => [chip.pill, pressed && styles.pressed]}>
      <Ionicons name="flame" size={18} color={FLAME} />
      <Text style={chip.count}>{days}</Text>
    </Pressable>
  );
}

const chip = StyleSheet.create({
  pill: { height: STREAK_CHIP_HEIGHT, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 10, paddingRight: 14, borderRadius: radius.radiusFull, backgroundColor: 'rgba(255,255,255,0.18)' },
  count: { ...typography.body, fontWeight: '700', color: colors.white },
});
