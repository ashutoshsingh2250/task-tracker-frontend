'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { Button } from './button';

type OverlayVariant = 'dialog' | 'drawer' | 'sheet';

export type OverlayProps = {
  open?: boolean;
  titleId: string;
  onClose: () => void;
  pending?: boolean;
  variant?: OverlayVariant;
  backdropClassName?: string;
  className?: string;
  children: ReactNode;
};

function focusable(root: HTMLElement) {
  return [...root.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])')];
}

export function Overlay({ open = true, titleId, onClose, pending = false, variant = 'dialog', backdropClassName = '', className = '', children }: OverlayProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const pendingRef = useRef(pending);
  useEffect(() => {
    onCloseRef.current = onClose;
    pendingRef.current = pending;
  });

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = panelRef.current;
    const items = panel ? focusable(panel) : [];
    const field = panel?.querySelector<HTMLElement>('input:not([disabled]), select:not([disabled]), textarea:not([disabled])');
    (items.find((item) => item.hasAttribute('data-initial-focus')) ?? field ?? items[0] ?? panel)?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        if (!pendingRef.current) onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab' || !panel) return;
      const current = focusable(panel);
      if (!current.length) return;
      const first = current[0];
      const last = current[current.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
      previous?.focus();
    };
  }, [open]);

  if (!open) return null;
  const layout = variant === 'drawer' ? 'justify-end' : variant === 'sheet' ? 'items-end' : 'items-center justify-center p-4';
  const panel = variant === 'drawer'
    ? 'h-full w-full max-w-xl overflow-auto border-s border-rule bg-surface p-5 sm:p-8'
    : variant === 'sheet'
      ? 'max-h-[85dvh] w-full overflow-auto rounded-t-[14px] border-t border-rule bg-surface p-5'
      : 'max-h-[90dvh] w-full max-w-lg overflow-auto rounded-[14px] border border-rule bg-surface p-5 sm:p-7';
  return (
    <div
      className={`fixed inset-0 z-50 flex bg-ink/50 ${layout} ${backdropClassName}`}
      onMouseDown={(event) => { if (!pending && event.target === event.currentTarget) onClose(); }}
    >
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className={`${panel} ${className}`}>
        {children}
      </div>
    </div>
  );
}

export function Dialog(props: Omit<OverlayProps, 'variant'>) {
  return <Overlay variant="dialog" {...props} />;
}

export function Drawer(props: Omit<OverlayProps, 'variant'>) {
  return <Overlay variant="drawer" {...props} />;
}

export function BottomSheet(props: Omit<OverlayProps, 'variant'>) {
  return <Overlay variant="sheet" {...props} />;
}

export function ConfirmDialog({
  open = true,
  titleId,
  title,
  description,
  confirmLabel,
  cancelLabel,
  pending = false,
  destructive = false,
  onConfirm,
  onClose,
}: {
  open?: boolean;
  titleId: string;
  title: ReactNode;
  description?: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  pending?: boolean;
  destructive?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} titleId={titleId} onClose={onClose} pending={pending}>
      <h2 id={titleId} className="font-display text-section font-semibold">{title}</h2>
      {description && <p className="mt-2 text-sm text-ink-muted">{description}</p>}
      <div className="mt-6 flex justify-end gap-2">
        <Button onClick={onClose} disabled={pending}>{cancelLabel}</Button>
        <Button variant={destructive ? 'danger' : 'primary'} pending={pending} onClick={onConfirm}>{confirmLabel}</Button>
      </div>
    </Dialog>
  );
}
