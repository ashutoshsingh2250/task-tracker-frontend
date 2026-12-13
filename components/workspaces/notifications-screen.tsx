import { PreviewScreenHeader } from './preview-screen-header';

const updates = [
  { title: 'Task assigned', detail: 'Confirm conveyor inspection notes was assigned to you.', time: '12:04' },
  { title: 'Shift update', detail: 'Dev Mehta checked in at Pune Plant 2.', time: '08:41' },
  { title: 'Leave request', detail: 'Mira Patel’s leave request is awaiting review.', time: 'Yesterday' },
];

export function NotificationsScreen() {
  return (
    <section className="px-4 py-6 sm:px-7" aria-labelledby="notifications-title">
      <PreviewScreenHeader title="Notifications" description="Recent updates for your workspace" />
      <ol className="mt-5 border-y border-rule">{updates.map((update) => <li key={update.title} className="flex min-h-20 items-start justify-between gap-4 border-b border-rule py-4 last:border-b-0"><span className="min-w-0"><span className="block font-semibold">{update.title}</span><span className="mt-1 block text-sm text-ink-muted">{update.detail}</span></span><time className="shrink-0 text-xs tabular-nums text-ink-muted">{update.time}</time></li>)}</ol>
      <p className="mt-4 text-xs text-ink-muted">Example updates. Sign in to load and manage your notifications.</p>
    </section>
  );
}
