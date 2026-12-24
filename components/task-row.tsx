import { TaskExpand } from './task-expand';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { PriorityMark, StatusMark } from './status-priority';

export type TaskRowData = {
  id: string;
  title: string;
  status: string;
  dueLabel?: string;
  dueUrgent?: boolean;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  assigneeLabel?: string;
};

export function TaskRow({ task, onOpen }: { task: TaskRowData; onOpen?: () => void }) {
  const t = useTranslations('Tasks');
  const category = task.status === 'Done' ? 'done' : task.status === 'Review' ? 'review' : task.status === 'In progress' ? 'progress' : 'todo';
  const content: ReactNode = (
    <>
      <span className="min-w-0 flex-1 truncate font-medium">{task.title}</span>
      <span className="hidden w-32 shrink-0 sm:block"><PriorityMark priority={task.priority} /></span>
      <span className="hidden w-40 shrink-0 truncate text-sm text-ink-muted md:block">{task.assigneeLabel ?? 'Unassigned'}</span>
      <span className="hidden w-28 shrink-0 sm:block"><StatusMark category={category}>{task.status}</StatusMark></span>
      <span className={`w-24 shrink-0 text-end text-sm tabular-nums ${task.dueUrgent ? 'font-semibold text-flagged' : 'text-ink-muted'}`}>
        {task.dueLabel ?? t('noDueDate')}
      </span>
    </>
  );

  return (
    <li className="flex min-h-[var(--density-row-comfortable)] items-center gap-4 border-b border-rule px-3 py-2 text-sm hover:bg-surface">
      {onOpen ? (
        <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-4 text-start">
          {content}
        </button>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-4">{content}</div>
      )}
      <TaskExpand task={task} />
    </li>
  );
}
