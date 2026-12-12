import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'quiet' | 'danger';
  children: ReactNode;
};

const variants = {
  primary: 'border-ink bg-ink text-surface hover:bg-surface hover:text-ink',
  quiet: 'border-rule bg-transparent text-ink hover:bg-paper',
  danger: 'border-flagged bg-flagged text-white hover:opacity-90',
} as const;

export function Button({ variant = 'quiet', className = '', type = 'button', children, ...props }: ButtonProps) {
  return (
    <button
      className={`inline-flex min-h-11 items-center justify-center border px-4 py-2 text-sm font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-55 ${variants[variant]} ${className}`}
      type={type}
      {...props}
    >
      {children}
    </button>
  );
}
