import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/AppText';

import type { TranslationKey } from '@/constants/i18n';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { AnimatedMoneyAmount } from '@/components/AnimatedMoneyAmount';
import { FinanceNumber } from '@/components/FinanceNumber';
import { formatPercentage } from '@/lib/budgetSummary';
import type { DashboardFacts, Direction } from '@/lib/dashboardFacts';
import { formatRinggit } from '@/lib/expenseHistory';
import { formatTaskDeadline } from '@/lib/tasks';
import { useI18n } from '@/providers/LanguageProvider';

type IconName = ComponentProps<typeof Ionicons>['name'];
const ringgit = (cents: number) => formatRinggit(cents / 100);
const directionKey: Record<Direction, TranslationKey> = { higher: 'home.higher', lower: 'home.lower', similar: 'home.similar' };

function useFormat() {
  const { language, t } = useI18n();
  return { language, t, outOfFive: (value: number) => t('home.outOfFive', { value: value.toFixed(1) }) };
}

/** The Overview card keeps the Unifyd gradient so it is always the most prominent. */
export function OverviewCard({ facts, front, memoryKey }: { facts: DashboardFacts; front: boolean; memoryKey: string }) {
  const { language, t, outOfFive } = useFormat();
  const { finance, academic, wellness } = facts;
  const used = finance.budgetCents ? Math.min(1, finance.spentCents / finance.budgetCents) : null;
  return (
    <LinearGradient colors={colors.brandGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.fill}>
      <View style={styles.cardBody}>
        <Text style={styles.overviewLabel}>{t('home.overview')}</Text>
        <View>
          <Text style={styles.overviewCaption}>{t('home.monthSpent')}</Text>
          <AnimatedMoneyAmount testID="overview-spent" cents={finance.spentCents} memoryKey={memoryKey} play={front} replayOnShow accessibilityLabel={t('home.monthSpentAmount', { amount: ringgit(finance.spentCents) })} style={styles.overviewAmount} />
          <Text style={styles.overviewLine}>{finance.remainingCents === null ? t('home.noBudget')
            : finance.remainingCents >= 0 ? t('home.budgetLeft', { amount: ringgit(finance.remainingCents), budget: ringgit(finance.budgetCents ?? 0) })
              : t('home.budgetOver', { amount: ringgit(-finance.remainingCents), budget: ringgit(finance.budgetCents ?? 0) })}</Text>
          {used !== null && <View style={[styles.track, styles.overviewTrack]}><View style={[styles.bar, { width: `${used * 100}%`, backgroundColor: colors.white }]} /></View>}
        </View>
        <View style={styles.overviewDivider} />
        <View style={styles.overviewSplit}>
          <View style={styles.flex}>
            <Text style={styles.overviewCaption}>{t('home.nextDeadline')}</Text>
            <Text style={styles.overviewLine} numberOfLines={2}>{academic.nextDeadline ? academic.nextDeadline.title : t('home.noDeadline')}</Text>
            {academic.nextDeadline && <Text style={styles.overviewSmall}>{formatTaskDeadline(academic.nextDeadline.deadline, language)}</Text>}
          </View>
          <View style={styles.flex}>
            <Text style={styles.overviewCaption}>{t('home.moodWeek')}</Text>
            <Text style={styles.overviewLine}>{wellness.averageMood === null ? t('home.noCheckIns') : outOfFive(wellness.averageMood)}</Text>
          </View>
        </View>
        <View style={styles.chips}>
          {([['home.dueSoon', academic.dueSoon], ['home.overdue', academic.overdue], ['home.checkIns', wellness.checkIns]] as const).map(([label, value]) => (
            <View key={label} style={styles.chip}>
              <Text style={styles.chipValue}>{value}</Text>
              <Text style={styles.chipLabel} numberOfLines={2}>{t(label)}</Text>
            </View>
          ))}
        </View>
      </View>
    </LinearGradient>
  );
}

/** Shared frame for the dark module cards: title, a way back to Overview, and an Open action. */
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

function Tile({ label, value, tone = 'normal', third = false }: { label: string; value: string; tone?: 'normal' | 'danger'; third?: boolean }) {
  return (
    <View style={[styles.tile, third && styles.tileThird]}>
      <Text style={[styles.tileValue, tone === 'danger' && styles.danger]}>{value}</Text>
      <Text style={styles.tileLabel}>{label}</Text>
    </View>
  );
}

const Note = ({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'warning' }) =>
  <Text style={[styles.note, tone === 'warning' && { color: ON_SHADE.warning }]}>{children}</Text>;

type ModuleProps = { facts: DashboardFacts; shade: string; onOverview: () => void; onCustomise: () => void; onOpen: () => void };
type MoneyProps = ModuleProps & { front: boolean; memoryKey: string };

export function MoneyCard({ facts, shade, onOverview, onCustomise, onOpen, front, memoryKey }: MoneyProps) {
  const { t } = useFormat();
  const { finance } = facts;
  const over = finance.remainingCents !== null && finance.remainingCents < 0;
  const used = finance.budgetCents ? Math.min(1, finance.spentCents / finance.budgetCents) : null;
  return (
    <ModuleCard title={t('home.panelMoney')} icon="wallet-outline" shade={shade} onOverview={onOverview} onCustomise={onCustomise} openLabel={t('home.openPanel', { name: t('tab.wallet') })} onOpen={onOpen}>
      <View>
        <Text style={styles.caption}>{t('home.monthSpent')}</Text>
        <AnimatedMoneyAmount testID="money-spent" cents={finance.spentCents} memoryKey={memoryKey} play={front} accessibilityLabel={t('home.monthSpentAmount', { amount: ringgit(finance.spentCents) })} style={styles.amount} />
        <Text style={[styles.line, over && styles.danger]}>{finance.remainingCents === null ? t('home.noBudget')
          : !over ? t('home.budgetLeft', { amount: ringgit(finance.remainingCents ?? 0), budget: ringgit(finance.budgetCents ?? 0) })
            : t('home.budgetOver', { amount: ringgit(-(finance.remainingCents ?? 0)), budget: ringgit(finance.budgetCents ?? 0) })}</Text>
        {used !== null && <View style={styles.track}><View style={[styles.bar, { width: `${used * 100}%`, backgroundColor: over ? ON_SHADE.danger : colors.white }]} /></View>}
      </View>
      {finance.expenseCount === 0 ? <Note>{t('home.noExpenses')}</Note> : <>
        {/* One compact line leaves room for all three top categories. */}
        <View style={styles.inlineStats}>
          <Text style={[styles.inlineText, styles.flex]} numberOfLines={1}>{finance.expenseCount === 1 ? t('home.expenseShortOne') : t('home.expensesShort', { count: finance.expenseCount })}</Text>
          {finance.percentUsed !== null && <Text style={[styles.inlineText, styles.flex, styles.inlineDivider, over && styles.danger]} numberOfLines={1}>
            {t('home.budgetUsedShort', { percent: formatPercentage(finance.percentUsed) })}</Text>}
        </View>
        <View style={styles.rows}>
          <Text style={styles.caption}>{t('home.topCategories')}</Text>
          {finance.topCategories.map(({ category, percent }) => (
            <View key={category} style={styles.categoryRow}>
              <Text style={[styles.rowLabel, styles.categoryLabel]} numberOfLines={1}>{t(`expense.category.${category}`)}</Text>
              <View style={[styles.track, styles.categoryTrack]}><View style={[styles.bar, { width: `${percent}%`, backgroundColor: colors.white }]} /></View>
              <FinanceNumber style={styles.rowValue}>{formatPercentage(percent)}</FinanceNumber>
            </View>
          ))}
        </View>
      </>}
    </ModuleCard>
  );
}

export function StudiesCard({ facts, shade, onOverview, onCustomise, onOpen }: ModuleProps) {
  const { language, t } = useFormat();
  const { academic } = facts;
  return (
    <ModuleCard title={t('home.panelStudies')} icon="calendar-outline" shade={shade} onOverview={onOverview} onCustomise={onCustomise} openLabel={t('home.openPanel', { name: t('tab.planner') })} onOpen={onOpen}>
      {academic.pending + academic.ongoing === 0 ? <Note>{t('home.noTasks')}</Note> : (
        <View style={styles.tiles}>
          <Tile label={t('home.pending')} value={String(academic.pending)} />
          <Tile label={t('home.ongoing')} value={String(academic.ongoing)} />
          <Tile label={t('home.overdue')} value={String(academic.overdue)} tone={academic.overdue > 0 ? 'danger' : 'normal'} />
          <Tile label={t('home.dueSoon')} value={String(academic.dueSoon)} />
        </View>
      )}
      <View style={styles.statLine}>
        <Text style={[styles.rowLabel, styles.flex]}>{t('home.completedRecently')}</Text>
        <Text style={styles.rowValue}>{academic.completedRecently}</Text>
      </View>
      <View style={styles.deadlineBox}>
        <Text style={styles.caption}>{t('home.nextDeadline')}</Text>
        {academic.nextDeadline ? <>
          <Text style={styles.line} numberOfLines={1}>{academic.nextDeadline.title}</Text>
          <Text style={styles.note} numberOfLines={1}>{academic.nextDeadline.subject} · {formatTaskDeadline(academic.nextDeadline.deadline, language)}</Text>
        </> : <Text style={styles.note}>{t('home.noDeadline')}</Text>}
      </View>
    </ModuleCard>
  );
}

export function WellbeingCard({ facts, shade, onOverview, onCustomise, onOpen }: ModuleProps) {
  const { t, outOfFive } = useFormat();
  const { wellness } = facts;
  return (
    <ModuleCard title={t('home.panelWellbeing')} icon="heart-outline" shade={shade} onOverview={onOverview} onCustomise={onCustomise} openLabel={t('home.openPanel', { name: t('tab.mind') })} onOpen={onOpen}>
      {wellness.checkIns === 0 ? <Note>{t('home.noMoodData')}</Note> : <>
        <View style={styles.tiles}>
          <Tile third label={t('home.checkIns')} value={String(wellness.checkIns)} />
          {wellness.averageMood !== null && <Tile third label={t('home.avgMood')} value={outOfFive(wellness.averageMood)} />}
          {wellness.averageStress !== null && <Tile third label={t('home.avgStress')} value={outOfFive(wellness.averageStress)} />}
        </View>
        {wellness.moodVsPrevious && wellness.stressVsPrevious && <Note>{t('home.vsPrevious', { mood: t(directionKey[wellness.moodVsPrevious]), stress: t(directionKey[wellness.stressVsPrevious]) })}</Note>}
      </>}
      {wellness.repeatedLowMood && (
        <View style={styles.notice}>
          <Ionicons name="leaf-outline" size={18} color={ON_SHADE.warning} />
          <View style={styles.flex}><Note tone="warning">{t('home.lowMoodNotice')}</Note><Note>{t('home.notAdvice')}</Note></View>
        </View>
      )}
    </ModuleCard>
  );
}

// Text on the blue module-card shades: white, a soft white for secondary text, and light status colours that keep
// about 4.5:1 on the shades (the dark-theme red, amber and grey were unreadable on blue).
const ON_SHADE = { muted: 'rgba(255,255,255,0.82)', danger: '#FFD5D0', warning: '#FFE08A' } as const;

const styles = StyleSheet.create({
  fill: { flex: 1, borderRadius: radius.radiusLg },
  flex: { flex: 1 },
  pressed: { opacity: 0.8 },
  cardBody: { flex: 1, padding: spacing.space5, gap: spacing.space4 },
  overviewLabel: { ...typography.label, color: colors.white, letterSpacing: 1.5, opacity: 0.85 },
  overviewCaption: { ...typography.label, color: colors.white, opacity: 0.85 },
  overviewAmount: { fontSize: 32, fontWeight: '700', color: colors.white, marginTop: spacing.space1, fontVariant: ['tabular-nums'] },
  overviewLine: { ...typography.body, color: colors.white, fontWeight: '600', marginTop: spacing.space1 },
  overviewSmall: { ...typography.label, color: colors.white, opacity: 0.85, marginTop: spacing.space1 },
  overviewTrack: { backgroundColor: 'rgba(255,255,255,0.3)' },
  overviewDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.3)' },
  overviewSplit: { flexDirection: 'row', gap: spacing.space4 },
  chips: { flexDirection: 'row', gap: spacing.space2 },
  chip: { flex: 1, borderRadius: radius.radiusMd, paddingVertical: spacing.space2, paddingHorizontal: spacing.space3, backgroundColor: 'rgba(255,255,255,0.16)' },
  chipValue: { fontSize: 18, fontWeight: '700', color: colors.white, fontVariant: ['tabular-nums'] },
  chipLabel: { ...typography.label, color: colors.white, opacity: 0.9 },
  moduleCard: { padding: spacing.space4, gap: spacing.space3 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.space3 },
  iconWrap: { width: 40, height: 40, borderRadius: radius.radiusSm, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' },
  title: { ...typography.sectionTitle, color: colors.white, flex: 1 },
  overviewButton: { width: 44, height: 44, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' },
  moduleBody: { flex: 1, gap: spacing.space3, overflow: 'hidden' },
  openButton: { minHeight: 44, borderRadius: radius.radiusFull, borderWidth: 1.5, borderColor: colors.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.space2 },
  openText: { ...typography.body, fontWeight: '700', color: colors.white },
  caption: { ...typography.label, color: ON_SHADE.muted },
  amount: { fontSize: 28, fontWeight: '700', color: colors.white, fontVariant: ['tabular-nums'], marginTop: spacing.space1 },
  line: { ...typography.body, fontWeight: '600', color: colors.white, marginTop: spacing.space1 },
  danger: { color: ON_SHADE.danger },
  track: { height: 6, borderRadius: radius.radiusFull, backgroundColor: 'rgba(255,255,255,0.22)', overflow: 'hidden', marginTop: spacing.space3 },
  bar: { height: '100%', borderRadius: radius.radiusFull },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.space2 },
  tile: { flexGrow: 1, flexBasis: '45%', minHeight: 46, borderRadius: radius.radiusMd, paddingHorizontal: spacing.space3, paddingVertical: spacing.space2, backgroundColor: 'rgba(255,255,255,0.12)', justifyContent: 'center', gap: 2 },
  tileThird: { flexBasis: '30%' },
  tileValue: { fontSize: 20, fontWeight: '700', color: colors.white, fontVariant: ['tabular-nums'] },
  tileLabel: { ...typography.label, color: ON_SHADE.muted },
  rows: { gap: spacing.space2 },
  categoryRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space3 },
  categoryTrack: { flex: 1, marginTop: 0 },
  rowLabel: { ...typography.label, color: colors.white },
  categoryLabel: { width: 120 },
  rowValue: { ...typography.label, color: colors.white, fontWeight: '700', minWidth: 48, textAlign: 'right', fontVariant: ['tabular-nums'] },
  statLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  inlineStats: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.radiusMd, paddingVertical: spacing.space2, paddingHorizontal: spacing.space3, backgroundColor: 'rgba(255,255,255,0.12)', gap: spacing.space3 },
  inlineText: { ...typography.label, color: colors.white, fontWeight: '600', textAlign: 'center' },
  inlineDivider: { borderLeftWidth: 1, borderLeftColor: 'rgba(255,255,255,0.25)', paddingLeft: spacing.space3 },
  deadlineBox: { borderRadius: radius.radiusMd, paddingHorizontal: spacing.space3, paddingVertical: spacing.space2, backgroundColor: 'rgba(255,255,255,0.12)', gap: 2 },
  note: { ...typography.label, color: ON_SHADE.muted, lineHeight: 18 },
  notice: { flexDirection: 'row', gap: spacing.space2, alignItems: 'flex-start' },
});
