'use client';

import { Button } from './button';
import { PriorityMark, StatusMark } from './status-priority';
import type { PreviewTask } from '../features/preview-data';

export function TaskDetailPanel({ task, onClose }: { task: PreviewTask; onClose: () => void }) {
  const category = task.status === 'Done' ? 'done' : task.status === 'Review' ? 'review' : task.status === 'In progress' ? 'progress' : 'todo';

  return (
    <div className="fixed inset-0 z-30 flex justify-end bg-ink/40" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <aside role="dialog" aria-modal="true" aria-labelledby="task-detail-title" className="h-full w-full max-w-xl overflow-auto border-s border-rule bg-surface p-5 sm:p-8">
        <div className="flex items-center justify-between gap-4"><p className="text-sm text-ink-muted">{task.id}</p><Button onClick={onClose}>Close</Button></div>
        <h2 id="task-detail-title" className="mt-6 font-display text-title font-bold">{task.title}</h2>
        <div className="mt-4 flex flex-wrap items-center gap-4"><StatusMark category={category}>{task.status}</StatusMark><PriorityMark priority={task.priority} /></div>
        <p className="mt-7 text-sm leading-6">{task.details}</p>
        <dl className="mt-8 grid grid-cols-2 border-y border-rule py-4 text-sm"><dt className="text-ink-muted">Assignee</dt><dd>{task.assigneeLabel}</dd><dt className="mt-4 text-ink-muted">Due</dt><dd className="mt-4 tabular-nums">{task.dueLabel}</dd></dl>
        <p className="mt-6 text-sm text-ink-muted">Preview task detail. Sign in to view activity, comments, and attachments.</p>
      </aside>
    </div>
  );
}
