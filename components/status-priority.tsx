import type { ReactNode } from 'react';

type StatusCategory = 'todo' | 'progress' | 'review' | 'done' | 'pending' | 'blocked';

const statusStyle: Record<StatusCategory, string> = {
  todo: 'border-rule text-ink-muted',
  progress: 'border-status-progress text-status-progress',
  review: 'border-status-review text-status-review',
  done: 'border-status-done text-status-done',
  pending: 'border-late text-late',
  blocked: 'border-flagged text-flagged',
};

export function StatusBadge({ tone, children }: { tone: 'success' | 'warning' | 'danger' | 'information' | 'neutral'; children: ReactNode }) {
  const toneClass = {
    success: 'text-success',
    warning: 'text-warning',
    danger: 'text-danger',
    information: 'text-information',
    neutral: 'text-ink-muted',
  }[tone];
  return <span className={`inline-flex min-h-6 items-center rounded-status border border-current px-2 text-meta font-semibold ${toneClass}`}>{children}</span>;
}

export function StatusMark({ category, children }: { category: StatusCategory; children: ReactNode }) {
  return (
    <span className={`inline-flex min-h-6 items-center gap-2 border-s-2 px-2 text-xs font-semibold ${statusStyle[category]}`}>
      <span aria-hidden="true" className="size-1.5 shrink-0 border border-current" />
      {children}
    </span>
  );
}

type Priority = 'low' | 'medium' | 'high' | 'urgent';

const priorityStyle: Record<Priority, string> = {
  low: 'text-priority-low',
  medium: 'text-priority-medium',
  high: 'text-priority-high',
  urgent: 'text-priority-urgent',
};

const priorityGlyph: Record<Priority, string> = {
  low: '·',
  medium: '—',
  high: '▲',
  urgent: '◆',
};

export function PriorityMark({ priority, label }: { priority: Priority; label?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${priorityStyle[priority]}`}>
      <span aria-hidden="true" className="text-sm leading-none">{priorityGlyph[priority]}</span>
      <span className={label ? undefined : 'capitalize'}>{label ?? priority}</span>
    </span>
  );
}
