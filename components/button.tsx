import Link from 'next/link';
import type { ButtonHTMLAttributes, ComponentProps, ReactNode } from 'react';

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'quiet' | 'danger';
  children: ReactNode;
};

const variants = {
  primary: 'border-ink bg-ink text-surface hover:bg-surface hover:text-ink',
  quiet: 'border-ink-muted bg-transparent text-ink hover:bg-paper',
  danger: 'border-flagged bg-flagged text-flagged-contrast hover:opacity-90',
} as const;

const buttonClass = 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-panel border px-4 py-2 text-secondary font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-55';

export function Button({ variant = 'quiet', className = '', type = 'button', children, ...props }: ButtonProps) {
  return (
    <button
      className={`${buttonClass} ${variants[variant]} ${className}`}
      type={type}
      {...props}
    >
      {children}
    </button>
  );
}

export function ActionLink({ variant = 'quiet', className = '', ...props }: ComponentProps<typeof Link> & { variant?: 'primary' | 'quiet' }) {
  return <Link className={`${buttonClass} ${variants[variant]} ${className}`} {...props} />;
}
