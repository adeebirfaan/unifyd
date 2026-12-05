import type { LanguagePreference, TranslationKey } from '@/constants/i18n';
import type { DashboardFacts } from '@/lib/dashboardFacts';

// Module 8 summary in Poof's sheet. The AI text comes from /api/insights/generate; when the AI is not
// available, this module writes the same four sections from the device facts with fixed rules (no AI).

export type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;
export const WEEK_SUMMARY_SECTIONS = ['finance', 'academic', 'focus', 'wellness'] as const;
export type WeekSummarySection = (typeof WEEK_SUMMARY_SECTIONS)[number];
export type WeekSummaryText = Record<WeekSummarySection, string>;

const money = (cents: number) => `RM ${new Intl.NumberFormat('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(cents / 100)}`;
const percent = (value: number, language: LanguagePreference) =>
  `${new Intl.NumberFormat(language === 'ms' ? 'ms-MY' : 'en-MY', { maximumFractionDigits: 1 }).format(value)}%`;
const decimal = (value: number, language: LanguagePreference) =>
  new Intl.NumberFormat(language === 'ms' ? 'ms-MY' : 'en-MY', { maximumFractionDigits: 1 }).format(value);
const plural = (t: Translate, count: number, one: TranslationKey, many: TranslationKey, values: Record<string, string | number> = {}) =>
  t(count === 1 ? one : many, { count, ...values });

function budgetLine(t: Translate, language: LanguagePreference, budget: { budgetCents: number | null; remainingCents: number | null; percentUsed: number | null }, weekly: boolean) {
  if (budget.budgetCents === null || budget.remainingCents === null) return null;
  const values = { budget: money(budget.budgetCents) };
  if (budget.remainingCents < 0) return t(weekly ? 'poof.week.weeklyOver' : 'poof.week.monthlyOver', { ...values, over: money(-budget.remainingCents) });
  return t(weekly ? 'poof.week.weeklyUsed' : 'poof.week.monthlyUsed', { ...values, percent: percent(budget.percentUsed ?? 0, language), left: money(budget.remainingCents) });
}

function financeText(facts: DashboardFacts, t: Translate, language: LanguagePreference) {
  const { finance } = facts;
  if (finance.expenseCount === 0 && finance.week.spentCents === 0) {
    return [t('poof.week.moneyNone'), budgetLine(t, language, finance.week, true) ?? budgetLine(t, language, finance, false)].filter(Boolean).join(' ');
  }
  const spent = plural(t, finance.expenseCount, 'poof.week.moneySpentOne', 'poof.week.moneySpentMany', { amount: money(finance.spentCents) });
  // The weekly budget is the closer goal, so it is shown when both exist.
  const budget = budgetLine(t, language, finance.week, true) ?? budgetLine(t, language, finance, false);
  return budget ? `${spent} ${budget}` : spent;
}

function academicText(facts: DashboardFacts, t: Translate) {
  const { academic } = facts;
  const open = academic.pending + academic.ongoing;
  const parts: string[] = [];
  if (open === 0) parts.push(t('poof.week.tasksNone'));
  else parts.push(plural(t, open, 'poof.week.tasksOpenOne', 'poof.week.tasksOpenMany', { overdue: academic.overdue, dueSoon: academic.dueSoon }));
  if (academic.completedRecently > 0) parts.push(plural(t, academic.completedRecently, 'poof.week.tasksDoneOne', 'poof.week.tasksDoneMany'));
  return parts.join(' ');
}

function focusText(facts: DashboardFacts, t: Translate) {
  const { focus } = facts;
  if (focus.rounds === 0) return t('poof.week.focusNone');
  const hours = Math.floor(focus.focusMinutes / 60);
  const minutes = focus.focusMinutes % 60;
  const duration = hours > 0 ? t('poof.week.hoursMinutes', { hours, minutes }) : t('poof.week.minutes', { minutes });
  return plural(t, focus.rounds, 'poof.week.focusOne', 'poof.week.focusMany', { duration });
}

function wellnessText(facts: DashboardFacts, t: Translate, language: LanguagePreference) {
  const { wellness } = facts;
  if (wellness.checkIns === 0 || wellness.averageMood === null || wellness.averageStress === null) return t('poof.week.moodNone');
  const line = plural(t, wellness.checkIns, 'poof.week.moodOne', 'poof.week.moodMany', {
    mood: decimal(wellness.averageMood, language), stress: decimal(wellness.averageStress, language),
  });
  return wellness.repeatedLowMood ? `${line} ${t('poof.week.moodLow')}` : line;
}

/** The rule-based quick summary: four short sections built only from verified device facts. */
export function quickWeekSummary(facts: DashboardFacts, t: Translate, language: LanguagePreference): WeekSummaryText {
  return {
    finance: financeText(facts, t, language),
    academic: academicText(facts, t),
    focus: focusText(facts, t),
    wellness: wellnessText(facts, t, language),
  };
}
