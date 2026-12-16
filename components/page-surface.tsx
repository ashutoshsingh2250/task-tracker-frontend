import type { ReactNode } from 'react';
import { Button } from './button';

type PageHeaderProps = {
  id?: string;
  title: string;
  description?: ReactNode;
  before?: ReactNode;
  actions?: ReactNode;
};

export function PageHeader({ id, title, description, before, actions }: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-5">
      <div className="min-w-0">
        {before}
        <h1 id={id} className="font-display text-title font-bold tracking-display [overflow-wrap:anywhere]">{title}</h1>
        {description && <p className="mt-2 max-w-[70ch] text-secondary leading-6 text-ink-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Feedback({ children, tone = 'status', className = '' }: {
  children: ReactNode;
  tone?: 'status' | 'error' | 'empty';
  className?: string;
}) {
  const appearance = {
    status: 'border-s-2 border-rule bg-surface',
    error: 'border-s-2 border-flagged bg-surface',
    empty: 'border-y border-rule text-ink-muted',
  };
  return <p role={tone === 'error' ? 'alert' : 'status'} className={`break-words px-3 py-3 text-secondary ${appearance[tone]} ${className}`}>{children}</p>;
}

export function TableFrame({ children, label, className = '' }: { children: ReactNode; label: string; className?: string }) {
  return (
    <div role="region" aria-label={label} tabIndex={0} className={`max-h-[65dvh] max-w-full overflow-auto border-y border-rule bg-surface tabular-nums [&_thead]:sticky [&_thead]:top-0 [&_thead]:z-1 [&_thead]:bg-surface ${className}`}>
      {children}
    </div>
  );
}

export function Panel({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="rounded-panel border border-rule bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="section-title">{title}</h2>{actions}</div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function Section({ id, title, children, actions }: { id: string; title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section aria-labelledby={id} className="border-t border-rule pt-6">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 id={id} className="section-title">{title}</h2>{actions}</div>
      {children}
    </section>
  );
}

export function Divider() {
  return <hr className="border-rule" />;
}

export function Toolbar({ label, children }: { label: string; children: ReactNode }) {
  return <div role="toolbar" aria-label={label} className="flex flex-wrap items-center gap-2">{children}</div>;
}

export function Pagination({ hasMore, loading = false, label, onLoadMore }: { hasMore: boolean; loading?: boolean; label: string; onLoadMore: () => void }) {
  if (!hasMore) return null;
  return <Button className="mt-3" pending={loading} onClick={onLoadMore}>{label}</Button>;
}

export function EmptyState({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div>
      <Feedback tone="empty">{children}</Feedback>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function Alert({ tone = 'status', children, className = '' }: { tone?: 'status' | 'error'; children: ReactNode; className?: string }) {
  return <Feedback tone={tone} className={className}>{children}</Feedback>;
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={`h-4 bg-rule ${className}`} />;
}
