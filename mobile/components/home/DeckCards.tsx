import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Text } from '@/components/AppText';

import type { TranslationKey } from '@/constants/i18n';
import { categoryPaletteOnShade, colors, homeDeckPalette, radius, spacing, typography } from '@/constants/theme';
import { AnimatedMoneyAmount } from '@/components/AnimatedMoneyAmount';
import { FinanceNumber } from '@/components/FinanceNumber';
import { MOOD_ICONS } from '@/components/mind/levelIcons';
import { dueText } from '@/components/planner/dueText';
import { SubjectDueLine } from '@/components/planner/SubjectDueLine';
import { formatPercentage } from '@/lib/budgetSummary';
import type { DashboardFacts } from '@/lib/dashboardFacts';
import { formatRinggit } from '@/lib/expenseHistory';
import type { HomeCards } from '@/lib/homeCards';
import { moodLabelKey, stressLabelKey } from '@/lib/moodEntries';
import { levelFromAverage, weekdayNumber } from '@/lib/wellbeingOverview';
import { useI18n } from '@/providers/LanguageProvider';

/**
 * Home deck (revamp 2026-12-08, owner request: only what a student wants to know at a glance, and more colour).
 * Overview answers "how am I doing?" with three rings (budget, this week's tasks, check-in days) and the next
 * deadline. Each module card answers its own question: where the money went (a category donut, today's spend and
 * what is left per day), what is due (this week's progress, urgent counts, Focus time, the next two tasks), and how
 * the week felt (the mood word and one coloured face per day). The cards stay blue; only the data marks are coloured.
 */

type IconName = ComponentProps<typeof Ionicons>['name'];
const ringgit = (cents: number) => formatRinggit(cents / 100);

/** Study time in words; `short` is the compact form for a narrow tile ("1h 45m"). */
function useMinutes() {
  const { t } = useI18n();
  return (total: number, short = false) => {
    const hours = Math.floor(total / 60);
    const minutes = total % 60;
    return hours ? t(short ? 'home.focusShortHM' : 'focus.durationHM', { hours, minutes }) : t('focus.durationM', { minutes });
  };
}

/** A progress ring; the value and label beside or inside it always carry the meaning too. */
function Ring({ size, stroke, fraction, color, track, children }: { size: number; stroke: number; fraction: number; color: string; track: string; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  const filled = Math.max(0, Math.min(1, fraction));
  return <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <Svg width={size} height={size} style={styles.rotated}>
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
      {filled > 0 && <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round"
        strokeDasharray={`${length} ${length}`} strokeDashoffset={length * (1 - filled)} />}
    </Svg>
    <View style={StyleSheet.absoluteFill} pointerEvents="none"><View style={styles.ringCentre}>{children}</View></View>
  </View>;
}

/** This month's spending by category, one coloured arc each, largest first from the top. */
function Donut({ size, stroke, categories, children }: { size: number; stroke: number; categories: HomeCards['finance']['categories']; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  const total = categories.reduce((sum, entry) => sum + entry.cents, 0);
  // A small gap between arcs keeps neighbouring colours apart; a single category draws a full ring.
  const gap = categories.length > 1 ? 3 : 0;
  let start = 0;
  return <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <Svg width={size} height={size} style={styles.rotated}>
      <Circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.16)" strokeWidth={stroke} fill="none" />
      {total > 0 && categories.map((entry) => {
        const arc = (entry.cents / total) * length;
        const offset = start;
        start += arc;
        return <Circle key={entry.category} cx={size / 2} cy={size / 2} r={r} stroke={categoryPaletteOnShade[entry.category]} strokeWidth={stroke} fill="none"
          strokeDasharray={`${Math.max(0.5, arc - gap)} ${length}`} strokeDashoffset={-offset} />;
      })}
    </Svg>
    <View style={StyleSheet.absoluteFill} pointerEvents="none"><View style={styles.ringCentre}>{children}</View></View>
  </View>;
}

function RingTile({ testID, label, a11y, fraction, color, value, money = false }: {
  testID: string; label: string; a11y: string; fraction: number; color: string; value: string; money?: boolean;
}) {
  return <View testID={testID} accessible accessibilityLabel={a11y} style={styles.ringTile}>
    <Ring size={60} stroke={6} fraction={fraction} color={color} track="rgba(255,255,255,0.22)">
      {money ? <FinanceNumber maxFontSizeMultiplier={1} style={styles.ringValue}>{value}</FinanceNumber>
        : <Text maxFontSizeMultiplier={1} style={styles.ringValue}>{value}</Text>}
    </Ring>
    <Text numberOfLines={2} style={styles.ringLabel}>{label}</Text>
  </View>;
}

/** The Overview card keeps the Unifyd gradient so it is always the most prominent. */
export function OverviewCard({ facts, cards, front, memoryKey, hint }: { facts: DashboardFacts; cards: HomeCards; front: boolean; memoryKey: string; hint?: ReactNode }) {
  const { language, t } = useI18n();
  const { finance } = facts;
  const { studies, wellbeing } = cards;
  const next = studies.upNext[0];
  const over = finance.remainingCents !== null && finance.remainingCents < 0;
  const percent = finance.percentUsed === null ? null : formatPercentage(finance.percentUsed);
  return (
    <LinearGradient colors={colors.brandGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.fill}>
      <View style={styles.cardBody}>
        <Text style={styles.overviewLabel}>{t('home.overview')}</Text>
        <View>
          <Text style={styles.overviewCaption}>{t('home.monthSpent')}</Text>
          <AnimatedMoneyAmount testID="overview-spent" cents={finance.spentCents} memoryKey={memoryKey} play={front} replayOnShow accessibilityLabel={t('home.monthSpentAmount', { amount: ringgit(finance.spentCents) })} style={styles.overviewAmount} />
          <Text style={styles.overviewLine}>{finance.remainingCents === null ? t('home.noBudget')
            : !over ? t('home.budgetLeft', { amount: ringgit(finance.remainingCents), budget: ringgit(finance.budgetCents ?? 0) })
              : t('home.budgetOver', { amount: ringgit(-finance.remainingCents), budget: ringgit(finance.budgetCents ?? 0) })}</Text>
        </View>
        <View style={styles.rings}>
          <RingTile testID="overview-ring-budget" money={percent !== null} label={t(percent === null ? 'home.ringNoBudget' : 'home.ringBudget')}
            a11y={percent === null ? t('home.ringNoBudgetA11y') : t('home.ringBudgetA11y', { percent })}
            fraction={finance.budgetCents ? finance.spentCents / finance.budgetCents : 0} color={over ? homeDeckPalette.budgetOver : homeDeckPalette.budget} value={percent ?? '—'} />
          <RingTile testID="overview-ring-tasks" label={t('home.ringTasks')} a11y={t('home.ringTasksA11y', { done: studies.weekDone, total: studies.weekDue })}
            fraction={studies.weekDue ? studies.weekDone / studies.weekDue : 0} color={homeDeckPalette.tasks} value={studies.weekDue ? `${studies.weekDone}/${studies.weekDue}` : '—'} />
          <RingTile testID="overview-ring-checkins" label={t('home.ringCheckIns')} a11y={t('home.ringCheckInsA11y', { count: wellbeing.daysCheckedIn })}
            fraction={wellbeing.daysCheckedIn / 7} color={homeDeckPalette.checkIns} value={`${wellbeing.daysCheckedIn}/7`} />
        </View>
        <View testID="overview-next" style={styles.nextBox}>
          <Ionicons name="flag-outline" size={18} color={colors.white} />
          <View style={styles.flex}>
            <Text style={styles.overviewCaption}>{t('home.upNext')}</Text>
            {next ? <>
              <Text style={styles.nextTitle} numberOfLines={1}>{next.title}</Text>
              <SubjectDueLine subject={next.subject} due={dueText(next, new Date(), language, t).text} style={styles.overviewSmall} />
            </> : <Text style={styles.nextTitle}>{t('home.noDeadline')}</Text>}
          </View>
        </View>
        {hint}
      </View>
    </LinearGradient>
  );
}

/** Shared frame for the module cards: title, colour choice, a way back to Overview, and an Open action. */
function ModuleCard({ title, icon, shade, onOverview, onCustomise, openLabel, onOpen, children }: {
  title: string; icon: IconName; shade: string; onOverview: () => void; onCustomise: () => void; openLabel: string; onOpen: () => void; children: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <View testID="card-surface" style={[styles.fill, styles.moduleCard, { backgroundColor: shade }]}>
      <View style={styles.header}>
        <View style={styles.iconWrap}><Ionicons name={icon} size={20} color={colors.white} /></View>
        <Text style={styles.title}>{title}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t('home.changeColour', { name: title })} onPress={onCustomise} style={({ pressed }) => [styles.overviewButton, pressed && styles.pressed]}>
          <Ionicons name="color-palette-outline" size={18} color={colors.white} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t('home.backToOverview')} onPress={onOverview} style={({ pressed }) => [styles.overviewButton, pressed && styles.pressed]}>
          <Ionicons name="grid-outline" size={18} color={colors.white} />
        </Pressable>
      </View>
      <View style={styles.moduleBody}>{children}</View>
      <Pressable accessibilityRole="button" accessibilityLabel={openLabel} onPress={onOpen} style={({ pressed }) => [styles.openButton, pressed && styles.pressed]}>
        <Text style={styles.openText}>{openLabel}</Text>
        <Ionicons name="arrow-forward" size={18} color={colors.white} />
      </Pressable>
    </View>
  );
}

/** A small figure with a coloured icon; money values use the finance font. */
function Tile({ testID, icon, accent, label, value, spoken = value, money = false, tone = 'normal' }: {
  testID?: string; icon: IconName; accent: string; label: string; value: string; spoken?: string; money?: boolean; tone?: 'normal' | 'danger';
}) {
  const valueStyle = [styles.tileValue, tone === 'danger' && styles.danger];
  return (
    <View testID={testID} accessible accessibilityLabel={`${label}: ${spoken}`} style={styles.tile}>
      {/* Icon beside the value, the label under it on up to two lines, so narrow tiles never cut the word. */}
      <View style={styles.tileTop}>
        <Ionicons name={icon} size={15} color={accent} />
        {money ? <FinanceNumber fit style={[valueStyle, styles.flexShrink]}>{value}</FinanceNumber> : <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[valueStyle, styles.flexShrink]}>{value}</Text>}
      </View>
      <Text numberOfLines={2} style={styles.tileLabel}>{label}</Text>
    </View>
  );
}

const Note = ({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'warning' }) =>
  <Text style={[styles.note, tone === 'warning' && { color: ON_SHADE.warning }]}>{children}</Text>;

type ModuleProps = { facts: DashboardFacts; cards: HomeCards; shade: string; onOverview: () => void; onCustomise: () => void; onOpen: () => void };
type MoneyProps = ModuleProps & { front: boolean; memoryKey: string };

export function MoneyCard({ facts, cards, shade, onOverview, onCustomise, onOpen, front, memoryKey }: MoneyProps) {
  const { t } = useI18n();
  const { finance } = facts;
  const { categories, todayCents, daysLeft, perDayLeftCents } = cards.finance;
  const over = finance.remainingCents !== null && finance.remainingCents < 0;
  return (
    <ModuleCard title={t('home.panelMoney')} icon="wallet-outline" shade={shade} onOverview={onOverview} onCustomise={onCustomise} openLabel={t('home.openPanel', { name: t('tab.wallet') })} onOpen={onOpen}>
      <View>
        <Text style={styles.caption}>{t('home.monthSpent')}</Text>
        <AnimatedMoneyAmount testID="money-spent" cents={finance.spentCents} memoryKey={memoryKey} play={front} accessibilityLabel={t('home.monthSpentAmount', { amount: ringgit(finance.spentCents) })} style={styles.amount} />
      </View>
      {categories.length === 0 ? <Note>{t('home.noExpenses')}</Note> : (
        <View testID="money-donut" style={styles.donutRow}>
          <Donut size={100} stroke={14} categories={categories}>
            {finance.percentUsed !== null
              ? <><FinanceNumber maxFontSizeMultiplier={1.2} style={[styles.donutValue, over && styles.danger]}>{formatPercentage(finance.percentUsed)}</FinanceNumber>
                <Text maxFontSizeMultiplier={1.2} style={styles.donutLabel}>{t('home.ofBudget')}</Text></>
              : <Text maxFontSizeMultiplier={1.2} style={styles.donutLabel}>{finance.expenseCount === 1 ? t('home.expenseShortOne') : t('home.expensesShort', { count: finance.expenseCount })}</Text>}
          </Donut>
          <View style={styles.legend}>
            {categories.map(({ category, cents }) => {
              const amount = ringgit(cents);
              const share = formatPercentage(Math.round((cents / finance.spentCents) * 1000) / 10);
              return <View key={category} testID={`money-category-${category}`} accessible accessibilityLabel={t('home.categoryA11y', { name: t(`expense.category.${category}`), amount, percent: share })} style={styles.legendRow}>
                <View style={[styles.legendDot, { backgroundColor: categoryPaletteOnShade[category] }]} />
                <Text numberOfLines={1} style={[styles.legendName, styles.flex]}>{t(`expense.categoryShort.${category}`)}</Text>
                <FinanceNumber style={styles.legendAmount}>{amount}</FinanceNumber>
              </View>;
            })}
          </View>
        </View>
      )}
      <View style={styles.tiles}>
        <Tile testID="money-today" icon="today-outline" accent={homeDeckPalette.today} label={t('home.spentToday')} value={ringgit(todayCents)} money />
        {perDayLeftCents !== null
          ? <Tile testID="money-per-day" icon="speedometer-outline" accent={homeDeckPalette.done} label={t('wallet.perDayLeft')} value={ringgit(perDayLeftCents)} money />
          : <Tile testID="money-days-left" icon="calendar-outline" accent={homeDeckPalette.focus} label={t('wallet.daysLeft')} value={String(daysLeft)} />}
      </View>
    </ModuleCard>
  );
}

export function StudiesCard({ facts, cards, shade, onOverview, onCustomise, onOpen }: ModuleProps) {
  const { language, t } = useI18n();
  const minutes = useMinutes();
  const { academic, focus } = facts;
  const { weekDue, weekDone, dueToday, upNext } = cards.studies;
  const now = new Date();
  return (
    <ModuleCard title={t('home.panelStudies')} icon="calendar-outline" shade={shade} onOverview={onOverview} onCustomise={onCustomise} openLabel={t('home.openPanel', { name: t('tab.planner') })} onOpen={onOpen}>
      <View testID="studies-week" style={styles.progress}>
        <Text style={styles.line}>{weekDue ? t('studies.weekProgress', { done: weekDone, total: weekDue }) : t('studies.weekProgressNone')}</Text>
        {/* One segment per task due this week: green when done, so the count is also visible as a shape. */}
        {weekDue > 0 && <View style={styles.segments} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {Array.from({ length: Math.min(weekDue, 12) }, (_, index) => (
            <View key={index} style={[styles.segment, { backgroundColor: index < Math.round(weekDone / weekDue * Math.min(weekDue, 12)) ? homeDeckPalette.done : 'rgba(255,255,255,0.22)' }]} />
          ))}
        </View>}
      </View>
      <View style={styles.tiles}>
        <Tile testID="studies-overdue" icon="alert-circle-outline" accent={homeDeckPalette.overdue} label={t('home.overdue')} value={String(academic.overdue)} tone={academic.overdue > 0 ? 'danger' : 'normal'} />
        <Tile testID="studies-today" icon="time-outline" accent={homeDeckPalette.today} label={t('home.dueToday')} value={String(dueToday)} />
        <Tile testID="studies-focus" icon="hourglass-outline" accent={homeDeckPalette.focus} label={t('home.focusWeek')} value={minutes(focus.focusMinutes, true)} spoken={minutes(focus.focusMinutes)} />
      </View>
      <View style={styles.rows}>
        <Text style={styles.caption}>{t('home.upNext')}</Text>
        {upNext.length === 0 ? <Note>{t('home.noDeadline')}</Note> : upNext.map((task, index) => {
          const due = dueText(task, now, language, t);
          return <View key={`${task.title}-${index}`} testID="studies-next" style={styles.taskRow}>
            <View style={[styles.taskDot, { backgroundColor: due.urgency === 'today' ? homeDeckPalette.today : 'rgba(255,255,255,0.5)' }]} />
            <View style={styles.flex}>
              <Text style={styles.taskTitle} numberOfLines={1}>{task.title}</Text>
              <SubjectDueLine subject={task.subject} due={due.text} style={styles.note} />
            </View>
          </View>;
        })}
      </View>
    </ModuleCard>
  );
}

export function WellbeingCard({ facts, cards, shade, onOverview, onCustomise, onOpen }: ModuleProps) {
  const { language, t } = useI18n();
  const { wellness } = facts;
  const { days, checkedInToday } = cards.wellbeing;
  const locale = language === 'ms' ? 'ms-MY' : 'en-MY';
  const longDay = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'short' });
  const toDate = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
  const moodLevel = wellness.averageMood === null ? null : levelFromAverage(wellness.averageMood);
  const stressLevel = wellness.averageStress === null ? null : levelFromAverage(wellness.averageStress);
  return (
    <ModuleCard title={t('home.panelWellbeing')} icon="heart-outline" shade={shade} onOverview={onOverview} onCustomise={onCustomise} openLabel={t('home.openPanel', { name: t('tab.mind') })} onOpen={onOpen}>
      {moodLevel === null ? <Note>{t('home.noMoodData')}</Note> : (
        // Words only on screen (owner rule: few, simple words; no scores).
        <View testID="wellbeing-week" style={styles.moodTop}>
          <View style={[styles.moodFace, { backgroundColor: homeDeckPalette.mood[moodLevel - 1] }]}><Ionicons name={MOOD_ICONS[moodLevel - 1]} size={28} color={shade} /></View>
          <View style={styles.flex}>
            <Text style={styles.caption}>{t('mind.weekMoodLabel')}</Text>
            <Text style={styles.moodWord} numberOfLines={1}>{t(moodLabelKey(moodLevel))}</Text>
            {/* Left out with the low-mood notice, which needs the room. */}
            {stressLevel !== null && !wellness.repeatedLowMood && <View style={styles.stressRow}><Ionicons name="pulse-outline" size={14} color={ON_SHADE.muted} />
              <Text style={styles.note} numberOfLines={1}>{t('mind.stressIs', { level: t(stressLabelKey(stressLevel)) })}</Text></View>}
          </View>
        </View>
      )}
      <View testID="wellbeing-days" accessibilityLabel={t('home.moodDaysA11y')} style={styles.days}>
        {days.map((day, index) => {
          const date = toDate(day.date);
          const level = day.mood === null ? null : levelFromAverage(day.mood);
          const today = index === days.length - 1;
          return <View key={day.date} style={styles.day} accessible accessibilityLabel={level === null
            ? t('home.moodDayEmpty', { date: longDay.format(date) }) : t('home.moodDayA11y', { date: longDay.format(date), word: t(moodLabelKey(level)) })}>
            {level === null ? <View style={styles.dayEmpty} />
              : <View style={[styles.dayDot, { backgroundColor: homeDeckPalette.mood[level - 1] }]}><Ionicons name={MOOD_ICONS[level - 1]} size={22} color={shade} /></View>}
            <Text style={[styles.dayLetter, today && styles.dayToday]}>{t(`timetable.dayShort${weekdayNumber(date)}` as TranslationKey).slice(0, 1)}</Text>
          </View>;
        })}
      </View>
      {wellness.repeatedLowMood ? (
        <View style={styles.notice}>
          <Ionicons name="leaf-outline" size={18} color={ON_SHADE.warning} />
          <View style={styles.flex}><Note tone="warning">{t('home.lowMoodNotice')}</Note><Note>{t('home.notAdvice')}</Note></View>
        </View>
      ) : (
        <View testID="wellbeing-today" style={styles.todayRow}>
          <Ionicons name={checkedInToday ? 'checkmark-circle' : 'ellipse-outline'} size={18} color={checkedInToday ? homeDeckPalette.done : ON_SHADE.muted} />
          <Text style={styles.note}>{t(checkedInToday ? 'home.checkedInToday' : 'home.notCheckedInToday')}</Text>
        </View>
      )}
    </ModuleCard>
  );
}

// Text on the blue module-card shades: white, a soft white for secondary text, and light status colours that keep
// about 4.5:1 on the shades (the dark-theme red, amber and grey were unreadable on blue).
const ON_SHADE = { muted: 'rgba(255,255,255,0.82)', danger: '#FFD5D0', warning: '#FFE08A' } as const;

const styles = StyleSheet.create({
  // The cards grow with their text (no fixed or hidden overflow), so CardDeck can fit the tallest one.
  fill: { flexGrow: 1, borderRadius: radius.radiusLg },
  flex: { flex: 1 },
  flexShrink: { flexShrink: 1 },
  pressed: { opacity: 0.8 },
  rotated: { position: 'absolute', transform: [{ rotate: '-90deg' }] },
  ringCentre: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  // 16 padding and 12 gaps leave room for the swipe hint at the foot (2026-12-08).
  cardBody: { flexGrow: 1, padding: spacing.space4, paddingHorizontal: spacing.space5, gap: spacing.space3 },
  overviewLabel: { ...typography.label, color: colors.white, letterSpacing: 1.5, opacity: 0.85 },
  overviewCaption: { ...typography.label, color: colors.white, opacity: 0.85 },
  overviewAmount: { fontSize: 32, fontWeight: '700', color: colors.white, marginTop: spacing.space1, fontVariant: ['tabular-nums'] },
  overviewLine: { ...typography.body, color: colors.white, fontWeight: '600', marginTop: spacing.space1 },
  overviewSmall: { ...typography.label, color: colors.white, opacity: 0.85 },
  // The rings sit on a deeper blue tint so the coloured arcs stay clear over the light cyan end of the gradient.
  rings: { flexDirection: 'row', gap: spacing.space2 },
  ringTile: { flex: 1, alignItems: 'center', gap: 6, paddingVertical: spacing.space2, paddingHorizontal: spacing.space1, borderRadius: radius.radiusMd, backgroundColor: 'rgba(6,36,102,0.26)' },
  ringValue: { fontSize: 14, fontWeight: '700', color: colors.white },
  ringLabel: { ...typography.label, fontSize: 12, lineHeight: 15, color: colors.white, textAlign: 'center' },
  nextBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.space3, borderRadius: radius.radiusMd, paddingVertical: spacing.space2, paddingHorizontal: spacing.space3, backgroundColor: 'rgba(6,36,102,0.26)' },
  nextTitle: { ...typography.body, fontWeight: '600', color: colors.white },
  moduleCard: { padding: spacing.space4, gap: spacing.space3 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.space3 },
  iconWrap: { width: 40, height: 40, borderRadius: radius.radiusSm, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' },
  title: { ...typography.sectionTitle, color: colors.white, flex: 1 },
  overviewButton: { width: 44, height: 44, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' },
  moduleBody: { flexGrow: 1, gap: spacing.space3, justifyContent: 'space-between' },
  openButton: { minHeight: 44, borderRadius: radius.radiusFull, borderWidth: 1.5, borderColor: colors.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.space2 },
  openText: { ...typography.body, fontWeight: '700', color: colors.white },
  caption: { ...typography.label, color: ON_SHADE.muted },
  amount: { fontSize: 28, fontWeight: '700', color: colors.white, fontVariant: ['tabular-nums'], marginTop: 2 },
  line: { ...typography.body, fontWeight: '600', color: colors.white },
  danger: { color: ON_SHADE.danger },
  donutRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space4 },
  donutValue: { fontSize: 16, color: colors.white },
  donutLabel: { ...typography.label, fontSize: 11, lineHeight: 14, color: ON_SHADE.muted, textAlign: 'center', maxWidth: 64 },
  legend: { flex: 1, gap: 6 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendName: { ...typography.label, color: colors.white, fontWeight: '600' },
  legendAmount: { fontSize: 13, color: colors.white },
  tiles: { flexDirection: 'row', gap: spacing.space2 },
  tile: { flex: 1, minHeight: 52, borderRadius: radius.radiusMd, paddingHorizontal: spacing.space3, paddingVertical: spacing.space2, backgroundColor: 'rgba(255,255,255,0.12)', justifyContent: 'center', gap: 2 },
  tileTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tileValue: { fontSize: 17, fontWeight: '700', color: colors.white, fontVariant: ['tabular-nums'] },
  tileLabel: { ...typography.label, fontSize: 12, lineHeight: 15, color: ON_SHADE.muted },
  progress: { gap: spacing.space2 },
  segments: { flexDirection: 'row', gap: 4 },
  segment: { flex: 1, height: 8, borderRadius: radius.radiusFull },
  rows: { gap: spacing.space2 },
  taskRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space3 },
  taskDot: { width: 8, height: 8, borderRadius: 4 },
  taskTitle: { ...typography.body, fontWeight: '600', color: colors.white },
  moodTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.space3 },
  moodFace: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  moodWord: { fontSize: 22, fontWeight: '700', color: colors.white },
  stressRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space1, marginTop: 2 },
  // The week strip is the card's main picture, so it takes the room the old figures used.
  days: { flexDirection: 'row', justifyContent: 'space-between', borderRadius: radius.radiusMd, paddingVertical: spacing.space4, paddingHorizontal: spacing.space2, backgroundColor: 'rgba(255,255,255,0.08)' },
  day: { alignItems: 'center', gap: spacing.space2, minWidth: 38 },
  dayDot: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  dayEmpty: { width: 38, height: 38, borderRadius: 19, borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.4)' },
  dayLetter: { ...typography.label, fontSize: 12, color: ON_SHADE.muted },
  dayToday: { color: colors.white, fontWeight: '700' },
  todayRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2 },
  note: { ...typography.label, color: ON_SHADE.muted, lineHeight: 18 },
  notice: { flexDirection: 'row', gap: spacing.space2, alignItems: 'flex-start' },
});
