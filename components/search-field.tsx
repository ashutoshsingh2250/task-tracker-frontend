'use client';

import { useId, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { ActionIcon } from './action-icon';
import { IconButton } from './button';

export function SearchField({ label, value, onChange, maxLength, placeholder }: {
  label: string; value: string; onChange: (value: string) => void; maxLength?: number; placeholder?: string;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const t = useTranslations('Controls');
  return (
    <div className="search-field">
      <label htmlFor={id}>{label}</label>
      <div className="relative">
        <ActionIcon name="search" inline />
        <input ref={input} id={id} type="search" value={value} maxLength={maxLength} placeholder={placeholder ?? label}
          onChange={(event) => onChange(event.target.value)} className="form-control w-full" />
        {value && <IconButton aria-label={t('clearSearch')} onClick={() => {
          onChange('');
          input.current?.focus();
        }}><ActionIcon name="close" /></IconButton>}
      </div>
    </div>
  );
}
