'use client';

import { useTranslations } from 'next-intl';
import { Button } from './button';
import { Drawer } from './overlay';
import { PriorityMark, StatusMark } from './status-priority';
import type { PreviewTask } from '../features/preview-data';

export function TaskDetailPanel({ task, onClose }: { task: PreviewTask; onClose: () => void }) {
  const t = useTranslations('Preview');
  const category = task.status === 'Done' ? 'done' : task.status === 'Review' ? 'review' : task.status === 'In progress' ? 'progress' : 'todo';

  return (
    <Drawer titleId="task-detail-title" onClose={onClose}>
      <div className="flex items-center justify-between gap-4"><p className="text-sm text-ink-muted">{task.id}</p><Button onClick={onClose}>{t('close')}</Button></div>
      <h2 id="task-detail-title" className="mt-6 font-display text-title font-bold">{task.title}</h2>
      <div className="mt-4 flex flex-wrap items-center gap-4"><StatusMark category={category}>{task.status}</StatusMark><PriorityMark priority={task.priority} /></div>
      <p className="mt-7 text-sm leading-6">{task.details}</p>
      <dl className="mt-8 grid grid-cols-2 border-y border-rule py-4 text-sm"><dt className="text-ink-muted">{t('assignee')}</dt><dd>{task.assigneeLabel}</dd><dt className="mt-4 text-ink-muted">{t('due')}</dt><dd className="mt-4 tabular-nums">{task.dueLabel}</dd></dl>
      <p className="mt-6 text-sm text-ink-muted">{t('detail')}</p>
    </Drawer>
  );
}
