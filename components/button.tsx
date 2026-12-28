'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { ButtonHTMLAttributes, ComponentProps, ReactNode } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger';

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  pending?: boolean;
  children: ReactNode;
};

const variants = {
  primary: 'border-primary bg-primary text-on-primary hover:border-primary-hover hover:bg-primary-hover',
  secondary: 'border-control-border bg-surface text-heading hover:bg-primary-subtle',
  quiet: 'border-ink-muted bg-transparent text-ink hover:bg-paper',
  danger: 'border-flagged bg-flagged text-flagged-contrast hover:opacity-90',
} as const;

const buttonClass = 'inline-flex gap-2 min-h-11 max-w-full min-w-11 items-center justify-center rounded-control border px-4 py-2 text-secondary font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-55';

export function Button({ variant = 'quiet', pending = false, className = '', type = 'button', disabled, children, ...props }: ButtonProps) {
  return (
    <button
      className={`${buttonClass} ${variants[variant]} ${className}`}
      type={type}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      {...props}
    >
      {children}
    </button>
  );
}

export function ActionLink({ variant = 'quiet', className = '', ...props }: ComponentProps<typeof Link> & { variant?: 'primary' | 'secondary' | 'quiet' }) {
  return <Link className={`${buttonClass} ${variants[variant]} ${className}`} {...props} />;
}

export function IconButton({ className = '', children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { 'aria-label': string; pending?: boolean }) {
  const hint = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const tooltip = hint.current;
    const button = tooltip?.parentElement;
    if (!visible || !button || !tooltip?.showPopover) return;
    const rect = button.getBoundingClientRect();
    tooltip.showPopover();
    const left = rect.left + (rect.width - tooltip.offsetWidth) / 2;
    tooltip.style.left = Math.max(8, Math.min(left, window.innerWidth - tooltip.offsetWidth - 8)) + 'px';
    const above = rect.top - tooltip.offsetHeight - 6;
    const top = above >= 8 ? above : rect.bottom + 6;
    tooltip.style.top = Math.max(8, Math.min(top, window.innerHeight - tooltip.offsetHeight - 8)) + 'px';
    const hide = () => setVisible(false);
    function escape(event: KeyboardEvent) {
      // Let the enclosing dialog handle the same Escape and restore focus.
      if (event.key === 'Escape') hide();
    }
    window.addEventListener('keydown', escape, true);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    return () => {
      tooltip.hidePopover();
      window.removeEventListener('keydown', escape, true);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
    };
  }, [visible]);
  return (
    <Button className={`icon-button ${className}`} onPointerEnter={(event) => setVisible(event.pointerType === 'mouse')}
      onPointerLeave={() => setVisible(false)} onPointerDown={() => setVisible(false)}
      onFocus={(event) => setVisible(event.currentTarget.matches(':focus-visible'))} onBlur={() => setVisible(false)} {...props}>
      {children}
      <span ref={hint} popover="manual" aria-hidden className="action-hint">{props['aria-label']}</span>
    </Button>
  );
}
