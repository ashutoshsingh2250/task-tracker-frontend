'use client';

import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import type { SessionResponse } from '../lib/api/generated/types.gen';
import { discard, flush, pending, type Change } from '../features/tasks/offline';
import { taskKeys } from '../features/tasks/api/tasks';

export function TaskSync({ session }: { session: SessionResponse }) {
  const t = useTranslations('Tasks');
  const client = useQueryClient();
  const [items, setItems] = useState<Change[]>([]);
  const [retry, setRetry] = useState(false);
  useEffect(() => {
    let active = true;
    let busy = false;
    async function sync() {
      if (busy) return;
      busy = true;
      try {
        const list = await pending(session);
        if (!active) return;
        setItems(list);
        setRetry(false);
        if (list.length && navigator.onLine) {
          const replay = async () => active && flush(session, await pending(session));
          const updated = navigator.locks ? await navigator.locks.request('task-edits-sync', replay) : await replay();
          if (updated && active) void client.invalidateQueries({ queryKey: taskKeys.all });
          const remaining = await pending(session);
          if (active) setItems(remaining);
        }
      } catch { if (active) setRetry(true); }
      finally { busy = false; }
    }
    void sync();
    const timer = window.setInterval(sync, 30000);
    window.addEventListener('online', sync);
    window.addEventListener('task-queued', sync);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('online', sync);
      window.removeEventListener('task-queued', sync);
    };
  }, [client, session]);
  if (!items.length) return null;
  return <aside className="border-b border-rule bg-surface px-4 py-2 text-sm text-ink">
    <span role="status">{t('queueCount', { count: items.length })}</span>
    {retry && <button className="mx-2 min-h-11 underline" onClick={() => window.dispatchEvent(new Event('task-queued'))}>{t('queueRetry')}</button>}
    {items.filter(item => item.failed).map(item => <div key={item.key}>
      <Link className="underline" href={`/tasks/${encodeURIComponent(item.taskId)}`}>{t('queueReview')}</Link>
      {item.action === 'edit' && <div className="whitespace-pre-wrap break-words">
        {item.input.title && <p>{item.input.title}</p>}
        {item.input.description && <p>{item.input.description}</p>}
      </div>}
      <button className="mx-2 min-h-11 underline" onClick={() => void discard(session, item.key).then(() => window.dispatchEvent(new Event('task-queued'))).catch(() => setRetry(true))}>{t('queueDiscard')}</button>
    </div>)}
  </aside>;
}
