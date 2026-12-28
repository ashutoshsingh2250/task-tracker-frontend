'use client';

import { ValidatedInput } from '../../components/validated-input';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Button } from '../../components/button';
import type { TimeEntryResponse } from '../../lib/api/generated/types.gen';
import { useTasks } from '../tasks/api/tasks';

export type EntryInput = { minutes: number; taskId: string | null; note: string | null };

export function TimeEntryForm({ entry, busy, presentation = 'inline', onSave, onClose }: {
  entry?: TimeEntryResponse;
  busy: boolean;
  presentation?: 'inline' | 'sheet';
  onSave: (input: EntryInput) => void;
  onClose: () => void;
}) {
  const t = useTranslations('Timesheets');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(entry?.task ?? null);
  const tasks = useTasks({ q: search.trim() || undefined, archived: 'exclude', limit: '25' });
  const choices = tasks.data?.items ?? [];

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const minutes = Number(data.get('minutes'));
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) return;
    onSave({ minutes, taskId: selected?.id ?? null, note: String(data.get('note') ?? '').trim() || null });
  }

  return (
    <form onSubmit={submit} className={presentation === 'sheet' ? 'mt-4 space-y-4' : 'mt-4 space-y-4 border-s-2 border-rule ps-4'}>
      <fieldset disabled={busy} className="space-y-4">
        <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          <label className="min-w-0 text-secondary font-semibold">
            {t('minutes')}<ValidatedInput type="number" name="minutes" min={1} max={1440} step={1} defaultValue={entry?.minutes} required className="form-control mt-1 block w-full" />
          </label>
          <label className="min-w-0 text-secondary font-semibold">
            {t('searchTasks')}<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} className="form-control mt-1 block w-full" />
          </label>
        </div>
        <label className="block min-w-0 text-secondary font-semibold">
          {t('task')}
          <select className="form-control mt-1 block w-full" value={selected?.id ?? ''} onChange={(event) => setSelected(choices.find(({ id }) => id === event.target.value) ?? null)}>
            <option value="">{t('noTask')}</option>
            {selected && !choices.some(({ id }) => id === selected.id) && <option value={selected.id}>{selected.title}</option>}
            {choices.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
          </select>
        </label>
        {tasks.isError && <p role="status" className="text-secondary text-ink-muted">{t('tasksUnavailable')}</p>}
        {search.trim() && tasks.isSuccess && !choices.length && <p role="status" className="text-secondary text-ink-muted">{t('noMatches')}</p>}
        <label className="block text-secondary font-semibold">
          {t('note')}<textarea name="note" maxLength={500} rows={2} defaultValue={entry?.note ?? ''} className="form-control mt-1 block w-full py-2" />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary">{t('saveEntry')}</Button>
          <Button onClick={onClose}>{t('cancel')}</Button>
        </div>
      </fieldset>
    </form>
  );
}
