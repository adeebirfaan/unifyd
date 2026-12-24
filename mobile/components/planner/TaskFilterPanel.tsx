import { useState } from 'react';

import { FilterPanel } from '@/components/FilterPanel';
import { NO_TASK_FILTER } from '@/lib/studiesOverview';
import type { TaskBucket, TaskFilter } from '@/lib/studiesOverview';
import { useI18n } from '@/providers/LanguageProvider';

/** The label of each group in All tasks, shared by its headings, this panel and the active-filter tags. */
export const bucketLabelKey = {
  overdue: 'task.overdue', today: 'studies.dueToday', week: 'studies.nextSevenDays', later: 'studies.later', done: 'task.completed',
} as const satisfies Record<TaskBucket, string>;

/** The All tasks filter in the shared `FilterPanel`: one choice for Due and one for Subject, used together. */
export function TaskFilterPanel({ filter, buckets, subjects, countFor, onApply, onClose, bottom }: {
  filter: TaskFilter; buckets: readonly TaskBucket[]; subjects: readonly string[]; countFor: (filter: TaskFilter) => number;
  onApply: (filter: TaskFilter) => void; onClose: () => void; bottom: number;
}) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(filter);
  const count = countFor(draft);
  const groups = [
    ...(buckets.length > 0 ? [{ label: t('studies.filterDue'), options: [
      { id: 'due-any', label: t('studies.filterAnyTime'), selected: draft.due === null, onPress: () => setDraft({ ...draft, due: null }) },
      ...buckets.map((due) => ({ id: `due-${due}`, label: t(bucketLabelKey[due]), selected: draft.due === due, onPress: () => setDraft({ ...draft, due }) })),
    ] }] : []),
    ...(subjects.length > 0 ? [{ label: t('task.subject'), options: [
      { id: 'subject-any', label: t('studies.filterAnySubject'), selected: draft.subject === null, onPress: () => setDraft({ ...draft, subject: null }) },
      ...subjects.map((subject, index) => ({ id: `subject-${index}`, label: subject, selected: draft.subject === subject, onPress: () => setDraft({ ...draft, subject }) })),
    ] }] : []),
  ];
  return <FilterPanel idPrefix="all-tasks" groups={groups} bottom={bottom} onClose={onClose} onClear={() => setDraft(NO_TASK_FILTER)} onApply={() => onApply(draft)}
    applyLabel={count === 1 ? t('studies.filterShowOne') : t('studies.filterShowMany', { count })} />;
}
