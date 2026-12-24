import Link from 'next/link';
import { useTranslations } from 'next-intl';

export function TaskExpand({ task }: { task: { id: string; title: string } }) {
  const t = useTranslations('Tasks');
  const label = t('expandTask');
  return (
    <Link href={`/tasks/${encodeURIComponent(task.id)}`} prefetch={false}
      aria-label={label} aria-description={task.title} title={label}
      className="relative inline-flex size-11 shrink-0 items-center justify-center align-middle text-ink-muted hover:bg-primary-subtle hover:text-ink">
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 4h6v6m0-6-7 7M10 20H4v-6m0 6 7-7" />
      </svg>
    </Link>
  );
}
