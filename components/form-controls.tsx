import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';

type FieldProps = {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
};

function describedBy(id: string, hint?: ReactNode, error?: ReactNode) {
  return [hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined;
}

function FieldChrome({ id, label, hint, error, children }: FieldProps & { children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold">{label}</label>
      {children}
      {hint && <p id={`${id}-hint`} className="mt-1 text-meta text-ink-muted">{hint}</p>}
      {error && <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-flagged">{error}</p>}
    </div>
  );
}

const controlClass = 'form-control mt-2 w-full font-normal';

export function Input({ id, label, hint, error, className = '', ...props }: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <FieldChrome id={id} label={label} hint={hint} error={error}>
      <input id={id} aria-describedby={describedBy(id, hint, error)} aria-invalid={error ? true : undefined} className={`${controlClass} ${className}`} {...props} />
    </FieldChrome>
  );
}

export function Select({ id, label, hint, error, className = '', children, ...props }: FieldProps & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <FieldChrome id={id} label={label} hint={hint} error={error}>
      <select id={id} aria-describedby={describedBy(id, hint, error)} aria-invalid={error ? true : undefined} className={`${controlClass} ${className}`} {...props}>{children}</select>
    </FieldChrome>
  );
}

export function Textarea({ id, label, hint, error, className = '', ...props }: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <FieldChrome id={id} label={label} hint={hint} error={error}>
      <textarea id={id} aria-describedby={describedBy(id, hint, error)} aria-invalid={error ? true : undefined} className={`${controlClass} py-2 ${className}`} {...props} />
    </FieldChrome>
  );
}

export function DateField({ id, label, hint, error, ...props }: FieldProps & Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  return <Input id={id} label={label} hint={hint} error={error} type="date" {...props} />;
}

export function Checkbox({ id, label, hint, error, ...props }: FieldProps & Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  return (
    <div>
      <label htmlFor={id} className="flex min-h-11 items-center gap-3 text-sm font-semibold">
        <input id={id} type="checkbox" aria-describedby={describedBy(id, hint, error)} aria-invalid={error ? true : undefined} className="size-4" {...props} />
        {label}
      </label>
      {hint && <p id={`${id}-hint`} className="mt-1 text-meta text-ink-muted">{hint}</p>}
      {error && <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-flagged">{error}</p>}
    </div>
  );
}

export function Switch({ id, label, hint, error, ...props }: FieldProps & Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'role'>) {
  return <Checkbox id={id} label={label} hint={hint} error={error} role="switch" {...props} />;
}
