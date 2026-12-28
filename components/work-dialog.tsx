'use client';

import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { ActionIcon } from './action-icon';
import { IconButton } from './button';
import { useTranslations } from 'next-intl';

export function WorkDialog({ label, close, children, opener, busy = false }: {
  label: string; close: () => void; children: ReactNode; opener?: HTMLElement; busy?: boolean;
}) {
  const t = useTranslations('Tasks');
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const panel = ref.current!;
    const previous = opener ?? document.activeElement;
    const href = previous instanceof HTMLAnchorElement ? previous.href : null;
    panel.showModal();
    panel.querySelector<HTMLElement>('[data-initial-focus]')?.focus();
    return () => {
      panel.close();
      // Let the browser remove modal inertness before restoring the opener.
      requestAnimationFrame(() => {
        if (document.activeElement !== document.body) return;
        const trigger = previous instanceof HTMLElement && previous.isConnected ? previous :
          href && Array.from(document.links).find((link) => link.href === href && link.getClientRects().length);
        if (trigger) trigger.focus({ preventScroll: true });
      });
    };
  }, [opener]);
  function dismiss() {
    if (busy || ref.current?.querySelector('[aria-busy="true"]')) return;
    if (ref.current?.querySelector('[data-modified="true"]') && !window.confirm(t('discardPopup'))) return;
    ref.current?.close();
    close();
  }
  return <dialog ref={ref} className="work-dialog" aria-label={label} onCancel={(event) => {
    // React propagates cancel to ancestor dialogs. Escape belongs to the innermost panel.
    event.preventDefault();
    event.stopPropagation();
    dismiss();
  }}
    onClick={(event) => {
      if (event.target !== event.currentTarget) return;
      const rect = event.currentTarget.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dismiss();
    }}>
    <IconButton className="popup-close" disabled={busy} aria-label={t('closePopup')} onClick={dismiss}><ActionIcon name="close" /></IconButton>
    {children}
  </dialog>;
}
