'use client';

import { Feedback, PageHeader } from '../../components/page-surface';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { SlideTrack } from '../../components/slide-track';
import { collectPosition } from './collect-position';
import { listQueuedPunches, queueCapture, SNAPSHOT_KEY, type AttendanceSnapshot } from '../../lib/offline-punch-queue';

export function OfflineTodayFallback() {
  const t = useTranslations('Today');
  const [count, setCount] = useState<number | null>(null);

  const [snapshot, setSnapshot] = useState<AttendanceSnapshot>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [last, setLast] = useState<'IN' | 'OUT'>();
  const action = (last ? last === 'IN' : snapshot?.status === 'checkedIn') ? 'OUT' : 'IN';

  async function capture() {
    if (!snapshot || busy) return;
    setBusy(true);
    try {
      const position = await collectPosition(snapshot.threshold, new AbortController().signal).catch(() => null);
      if (!position) return setNotice(t('locationUnavailable'));
      if ((snapshot.threshold === undefined || position.coords.accuracy > snapshot.threshold)
        && !window.confirm(t('locationReview', { accuracy: Math.ceil(position.coords.accuracy) }))) return;
      if (JSON.parse(localStorage.getItem(SNAPSHOT_KEY) ?? 'null')?.owner !== snapshot.owner) return location.reload();
      await queueCapture(snapshot.owner, action, position, crypto.randomUUID());
      setLast(action);
      setNotice(t('punchQueued'));
      setCount((value) => (value ?? 0) + 1);
      if (navigator.onLine) location.replace('/today');
    } catch { setNotice(t('offlineStorageUnavailable')); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const saved: AttendanceSnapshot | null = JSON.parse(localStorage.getItem(SNAPSHOT_KEY) ?? 'null');
        const items = saved?.owner ? await listQueuedPunches(Date.now(), saved.owner) : [];
        if (active) {
          setSnapshot(saved ?? undefined);
          setCount(items.length);
          setLast(items.at(-1)?.type);
        }
      } catch { if (active) setCount(null); }
    };
    const reconnect = () => { if (location.pathname === '/today') location.reload(); };
    void load();
    window.addEventListener('storage', load);
    window.addEventListener('focus', load);
    window.addEventListener('online', reconnect);
    return () => {
      active = false;
      window.removeEventListener('storage', load);
      window.removeEventListener('focus', load);
      window.removeEventListener('online', reconnect);
    };
  }, []);

  return (
    <main className="mx-auto flex min-h-dvh max-w-6xl flex-col px-4 pt-6 text-ink lg:px-8">
      <PageHeader title={t('title')} description={t('offlineReady')} />
      <section className="mt-8 max-w-xl" aria-labelledby="offline-today-title">
        <h2 id="offline-today-title" className="section-title">{snapshot ? t('lastKnownStatus') : t('offlineCachedTitle')}</h2>
        <p className="mt-3 text-sm leading-6 text-ink-muted">{snapshot ? snapshot.date + ', ' + t(snapshot.status) : t('offlineCachedBody')}</p>
        {count === null ? <Feedback tone="error" className="mt-6">{t('offlineStorageUnavailable')}</Feedback> : <p role="status" className="mt-6 border-s-2 border-signal ps-3 text-sm">{count ? t('pendingPunches', { count }) : t('offlineNoPending')}</p>}
        {snapshot ? <div className="mt-4">
          <SlideTrack accessibleLabel={t(action === 'IN' ? 'sliderIn' : 'sliderOut')} key={action} busyLabel={t(action === 'IN' ? 'checkingIn' : 'checkingOut')} busy={busy} label={t(action === 'IN' ? 'slideToCheckIn' : 'slideToCheckOut')}
            handleLabel={t(action === 'IN' ? 'handleIn' : 'handleOut')} onComplete={() => void capture()} />
          <p role="status">{notice}</p>
        </div> : <p className="mt-4 text-sm text-ink-muted">{t('offlineAttendanceNotCached')}</p>}
      </section>
      <nav aria-label={t('primaryNavigation')} className="mt-auto grid grid-cols-4 border-t border-rule bg-navigation text-navigation-text sm:hidden">
        <span aria-current="page" className="flex min-h-14 items-center justify-center px-2 text-xs font-semibold">{t('todayTab')}</span>
        <span className="flex min-h-14 items-center justify-center px-2 text-xs">{t('tasksTab')}</span>
        <span className="flex min-h-14 items-center justify-center px-2 text-xs">{t('leaveTab')}</span>
        <span className="flex min-h-14 items-center justify-center px-2 text-xs">{t('moreTab')}</span>
      </nav>
    </main>
  );
}
