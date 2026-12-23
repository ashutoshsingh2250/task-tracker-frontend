'use client';

import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Button } from './button';
import { Input } from './form-controls';
import { BottomSheet } from './overlay';

export function CreateTaskDialog({ onClose, onCreate }: { onClose: () => void; onCreate: (title: string) => void }) {
  const t = useTranslations('Preview');
  const [title, setTitle] = useState('');

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = title.trim();
    if (value) onCreate(value);
  }

  return (
    <BottomSheet titleId="create-title" onClose={onClose}>
      <form onSubmit={submit}>
        <div className="flex items-center justify-between"><h2 id="create-title" className="font-display text-section font-semibold">{t('create')}</h2><Button onClick={onClose}>{t('close')}</Button></div>
        <div className="mt-6">
          <Input id="new-task-title" label={t('title')} required maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} placeholder={t('describe')} hint={t('hint')} />
        </div>
        <div className="mt-6 flex justify-end gap-2"><Button onClick={onClose}>{t('cancel')}</Button><Button type="submit" variant="primary">{t('add')}</Button></div>
      </form>
    </BottomSheet>
  );
}
