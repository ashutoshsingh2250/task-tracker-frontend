'use client';

import { ValidatedInput } from '../../components/validated-input';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Button } from '../../components/button';
import type { CreateLeaveRequestDto, LeaveTypeResponse } from '../../lib/api/generated/types.gen';

type DayPart = NonNullable<CreateLeaveRequestDto['startDayPart']>;
const dayParts = ['FULL', 'FIRST_HALF', 'SECOND_HALF'] as const;

export function LeaveRequestForm({ types, saving, onSubmit }: {
  types: LeaveTypeResponse[];
  saving: boolean;
  onSubmit: (input: CreateLeaveRequestDto) => void;
}) {
  const t = useTranslations('Leave');
  const controls = useTranslations('Controls');
  const [typeId, setTypeId] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const type = types.find((entry) => entry.id === typeId);
  const spansDays = Boolean(start && end && end > start);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!type || !start) return;
    // Some native date pickers submit even when the value is below min.
    if (end && end < start) {
      event.currentTarget.querySelector<HTMLInputElement>('[name="endDate"]')?.focus();
      return;
    }
    const form = new FormData(event.currentTarget);
    const reason = String(form.get('reason') ?? '').trim();
    onSubmit({
      leaveTypeId: type.id,
      startDate: start,
      ...(spansDays ? { endDate: end } : {}),
      ...(type.allowHalfDay ? {
        startDayPart: form.get('startDayPart') as DayPart,
        ...(spansDays ? { endDayPart: form.get('endDayPart') as DayPart } : {}),
      } : {}),
      ...(reason ? { reason } : {}),
    });
  }

  return (
    <form onSubmit={submit} className="mt-4 space-y-4">
      <fieldset disabled={saving} className="min-w-0 space-y-4">
        <label className="block text-secondary font-semibold">
          {t('type')}
          <select className="form-control mt-2 block w-full" value={typeId} onChange={(event) => setTypeId(event.target.value)} required>
            <option value="">{t('selectType')}</option>
            {types.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
          </select>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="min-w-0 text-secondary font-semibold">
            {t('startDate')}
            <ValidatedInput type="date" className="form-control mt-2 block w-full" value={start} required onChange={(event) => setStart(event.target.value)} />
          </label>
          <label className="min-w-0 text-secondary font-semibold">
            {t('endDate')}
            <ValidatedInput key={start} type="date" name="endDate" className="form-control mt-2 block w-full" value={end} min={start || undefined}
              relatedError={start && end && end < start ? controls('dateMin', { min: start }) : undefined}
              onChange={(event) => setEnd(event.target.value)} />
          </label>
          {type?.allowHalfDay && (
            <>
              <DayPartField label={t(spansDays ? 'startDayPart' : 'dayPart')} name="startDayPart" />
              {spansDays && <DayPartField label={t('endDayPart')} name="endDayPart" />}
            </>
          )}
        </div>
        <label className="block text-secondary font-semibold">
          {t('reasonOptional')}
          <textarea name="reason" maxLength={500} rows={3} className="form-control mt-2 block w-full py-2 font-normal" />
        </label>
        <Button type="submit" variant="primary" disabled={!type || !start}>{t(saving ? 'saving' : 'submit')}</Button>
      </fieldset>
    </form>
  );
}

function DayPartField({ label, name }: { label: string; name: string }) {
  const t = useTranslations('Leave');
  return (
    <label className="min-w-0 text-secondary font-semibold">
      {label}
      <select name={name} className="form-control mt-2 block w-full">
        {dayParts.map((part) => <option key={part} value={part}>{t(part)}</option>)}
      </select>
    </label>
  );
}
