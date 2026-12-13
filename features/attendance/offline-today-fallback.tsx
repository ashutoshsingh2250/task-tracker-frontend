'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { listQueuedPunches } from '../../lib/offline-punch-queue';

export function OfflineTodayFallback() {
  const t = useTranslations('Today');
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    const load = () => listQueuedPunches().then((items) => { if (active) setCount(items.length); }).catch(() => { if (active) setCount(null); });
    void load();
    window.addEventListener('focus', load);
    window.addEventListener('online', load);
    return () => {
      active = false;
      window.removeEventListener('focus', load);
      window.removeEventListener('online', load);
    };
  }, []);

  return (
    <main className="mx-auto min-h-dvh max-w-6xl px-4 pb-24 pt-6 text-ink sm:px-6 lg:px-8">
      <header className="border-b border-rule pb-4">
        <h1 className="font-display text-title font-bold tracking-display">{t('title')}</h1>
        <p className="mt-2 text-sm text-ink-muted">{t('offlineReady')}</p>
      </header>
      <section className="mt-8 max-w-xl" aria-labelledby="offline-today-title">
        <h2 id="offline-today-title" className="font-display text-section font-semibold">{t('offlineCachedTitle')}</h2>
        <p className="mt-3 text-sm leading-6 text-ink-muted">{t('offlineCachedBody')}</p>
        {count === null ? <p role="alert" className="mt-6 border-s-2 border-flagged ps-3 text-sm">{t('offlineStorageUnavailable')}</p> : <p role="status" className="mt-6 border-s-2 border-signal ps-3 text-sm">{count ? t('pendingPunches', { count }) : t('offlineNoPending')}</p>}
        <p className="mt-4 text-sm text-ink-muted">{t('offlineAttendanceNotCached')}</p>
      </section>
      <nav aria-label={t('primaryNavigation')} className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-rule bg-surface sm:hidden">
        <span aria-current="page" className="flex min-h-14 items-center justify-center border-b-2 border-signal px-2 text-xs font-semibold">{t('todayTab')}</span>
        <span className="flex min-h-14 items-center justify-center px-2 text-xs text-ink-muted">{t('tasksTab')}</span>
        <span className="flex min-h-14 items-center justify-center px-2 text-xs text-ink-muted">{t('leaveTab')}</span>
        <span className="flex min-h-14 items-center justify-center px-2 text-xs text-ink-muted">{t('moreTab')}</span>
      </nav>
    </main>
  );
}
