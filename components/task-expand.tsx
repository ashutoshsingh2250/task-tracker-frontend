import { ExternalLink } from 'lucide-react';
import { iconSize, iconStrokeWidth } from './icons';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

export function TaskExpand({ task }: { task: { id: string; title: string } }) {
  const t = useTranslations('Tasks');
  const label = t('expandTask');
  return (
    <Link href={`/tasks/${encodeURIComponent(task.id)}`} prefetch={false}
      aria-label={label} aria-description={task.title} title={label}
      className="relative inline-flex size-11 shrink-0 items-center justify-center align-middle text-ink-muted hover:bg-primary-subtle hover:text-ink">
      <ExternalLink aria-hidden size={iconSize.action} strokeWidth={iconStrokeWidth} />
    </Link>
  );
}
