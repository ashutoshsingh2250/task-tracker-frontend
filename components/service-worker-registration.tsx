'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from './button';

type InstallEvent = Event & { prompt(): Promise<unknown> };

export function ServiceWorkerRegistration() {
  const t = useTranslations('Install');
  const [offer, setOffer] = useState<InstallEvent | 'ios' | null>(null);

  useEffect(() => {
    if ('serviceWorker' in navigator && window.isSecureContext && process.env.NODE_ENV === 'production') {
      void navigator.serviceWorker.register('/serwist/sw.js', { scope: '/', updateViaCache: 'none' })
        .catch(() => console.warn('Service worker registration failed'));
    }
    if (window.matchMedia('(display-mode: standalone)').matches || ('standalone' in navigator && navigator.standalone)) return;
    let eligible = false;
    let prompt: InstallEvent | null = null;
    const show = () => {
      if (!eligible || sessionStorage.getItem('install-dismissed')) return;
      if (prompt) setOffer(prompt);
      else if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) setOffer('ios');
    };
    const capture = (event: Event) => {
      event.preventDefault();
      prompt = event as InstallEvent;
      show();
    };
    const action = () => { eligible = true; show(); };
    window.addEventListener('beforeinstallprompt', capture);
    window.addEventListener('pwa-action', action);
    window.addEventListener('appinstalled', dismiss);
    return () => {
      window.removeEventListener('beforeinstallprompt', capture);
      window.removeEventListener('pwa-action', action);
      window.removeEventListener('appinstalled', dismiss);
    };
  }, []);

  function dismiss() {
    setOffer(null);
    sessionStorage.setItem('install-dismissed', '1');
  }

  if (!offer) return null;
  return (
    <aside className="flex flex-wrap items-center justify-center gap-3 bg-surface p-3 text-ink" aria-label={t('action')}>
      {offer === 'ios' ? <p>{t('ios')}</p> : <Button variant="primary" onClick={() => { void offer.prompt().catch(() => undefined); dismiss(); }}>{t('action')}</Button>}
      <Button variant="quiet" onClick={dismiss}>{t('dismiss')}</Button>
    </aside>
  );
}
