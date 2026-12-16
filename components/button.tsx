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

const buttonClass = 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-control border px-4 py-2 text-secondary font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-55';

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
  return <Button className={`px-0 ${className}`} {...props}>{children}</Button>;
}
