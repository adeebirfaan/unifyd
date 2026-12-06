import type { TranslationKey } from '@/constants/i18n';
import { dueDescriptor } from '@/lib/studiesOverview';
import type { TaskRecord } from '@/lib/tasks';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

/**
 * Short deadline wording for the Studies deck and task rows (2026-12-06): "Overdue by 2 days", "Due today, 5:00 pm",
 * "Due tomorrow, 9:00 am", "Due Fri, 5:00 pm" within a week, else "Due 24 Dec, 5:00 pm". `urgent` marks overdue or today.
 */
export function dueText(task: Pick<TaskRecord, 'deadline'>, now: Date, language: 'en' | 'ms', t: Translate): { text: string; urgency: 'overdue' | 'today' | null } {
  const due = dueDescriptor(task, now);
  if (due.kind === 'none') return { text: t('studies.noDueDate'), urgency: null };
  const locale = language === 'ms' ? 'ms-MY' : 'en-MY';
  const date = new Date(task.deadline);
  const time = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(date);
  switch (due.kind) {
    case 'overdue': return { urgency: 'overdue', text: due.days === 0 ? t('studies.dueOverdue') : due.days === 1 ? t('studies.dueOverdueOne') : t('studies.dueOverdueMany', { count: due.days }) };
    case 'today': return { urgency: 'today', text: t('studies.dueTodayAt', { time }) };
    case 'tomorrow': return { urgency: null, text: t('studies.dueTomorrowAt', { time }) };
    case 'later': {
      const day = new Intl.DateTimeFormat(locale, due.days <= 6 ? { weekday: 'short' } : { day: 'numeric', month: 'short' }).format(date);
      return { urgency: null, text: t('studies.dueOn', { date: `${day}, ${time}` }) };
    }
  }
}
