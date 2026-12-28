'use client';

import { useId, useState, type InputHTMLAttributes } from 'react';
import { useTranslations } from 'next-intl';

export function ValidatedInput({ onChange, disabled, pattern, relatedError, ...props }: InputHTMLAttributes<HTMLInputElement> & { relatedError?: string }) {
  const t = useTranslations('Controls');
  const id = useId();
  const [error, setError] = useState('');
  const invalid = !disabled && Boolean(error || relatedError);

  function message(input: HTMLInputElement) {
    const state = input.validity;
    if (state.valid) return '';
    if (state.badInput) return t('invalid');
    if (state.valueMissing || !input.value.trim()) return t('required');
    if (state.patternMismatch && input.type === 'tel') return t('phoneFormat');
    if (state.customError) return input.validationMessage;
    if (state.rangeUnderflow) return t(input.type === 'date' ? 'dateMin' : 'min', { min: input.min });
    if (state.rangeOverflow) return t(input.type === 'date' ? 'dateMax' : 'max', { max: input.max });
    if (state.stepMismatch && input.type === 'number' && (!input.step || input.step === '1')) return t('whole');
    if (state.typeMismatch && input.type === 'email') return t('email');
    return t('invalid');
  }

  return <>
    <input {...props} disabled={disabled} pattern={pattern ?? (props.required && (!props.type || props.type === 'text' || props.type === 'search') ? '.*\\S.*' : undefined)}
      aria-invalid={invalid || undefined} aria-describedby={[props['aria-describedby'], invalid && id].filter(Boolean).join(' ') || undefined}
      onChange={(event) => {
        onChange?.(event);
        if (invalid) setError(message(event.currentTarget));
      }}
      onInvalid={(event) => {
        event.preventDefault();
        const input = event.currentTarget;
        setError(message(input));
        const first = Array.from(input.form?.elements ?? []).find((field) =>
          (field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement)
          && field.willValidate && !field.validity.valid);
        if (first && first !== input) return;
        for (let node = input.parentElement; node; node = node.parentElement) {
          if (node instanceof HTMLDetailsElement) node.open = true;
        }
        input.focus({ preventScroll: true });
        requestAnimationFrame(() => input.scrollIntoView?.({ block: 'center' }));
      }} />
    {invalid && <span id={id} role="alert" className="field-error">{error || relatedError}</span>}
  </>;
}

export function RecurrenceInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const t = useTranslations('Tasks');
  return <ValidatedInput value={value} placeholder="FREQ=WEEKLY;BYDAY=MO,WE,FR" maxLength={200} className="form-control mt-2 w-full"
    onChange={(event) => {
      const rule = event.target.value.trim();
      const valid = !rule || /^(?:RRULE:)?FREQ=(DAILY|WEEKLY|MONTHLY)(?:;[A-Z]+=[A-Z0-9,+-]+)*$/i.test(rule);
      event.target.setCustomValidity(valid ? '' : t('recurrenceFormatError'));
      onChange(event.target.value);
    }} />;
}
