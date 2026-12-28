'use client';

import { useState, type InputHTMLAttributes } from 'react';

type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  showLabel: string;
  hideLabel: string;
};

export function PasswordInput({ id, className, showLabel, hideLabel, ...inputProps }: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative mt-1 max-w-[var(--field-id)]">
      <input
        {...inputProps}
        id={id}
        type={visible ? 'text' : 'password'}
        className={`${className ?? ''} pe-14`}
      />
      <button
        type="button"
        aria-label={visible ? hideLabel : showLabel}
        aria-pressed={visible}
        onClick={() => setVisible((current) => !current)}
        className="absolute inset-y-0 end-0 inline-flex min-w-11 items-center justify-center text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
      >
        {visible ? (
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.2A10.9 10.9 0 0112 5c5 0 8.3 4.2 9 7-.3 1.2-1.1 2.5-2.3 3.6M6.2 6.2C4.4 7.3 3.3 9 3 12c.7 2.8 4 7 9 7 1.5 0 2.8-.4 4-1" />
          </svg>
        ) : (
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 12c.7-2.8 4-7 9-7s8.3 4.2 9 7c-.7 2.8-4 7-9 7s-8.3-4.2-9-7z" />
            <circle cx="12" cy="12" r="2.5" />
          </svg>
        )}
      </button>
    </div>
  );
}
