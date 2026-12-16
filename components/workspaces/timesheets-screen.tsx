'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { createEntry, getWeek, removeEntry, submitWeek, timesheetKeys, updateEntry } from '../../features/timesheets/api';
import { addDays, utcDate } from '../../features/timesheets/calendar';
import { TimeEntryForm, type EntryInput } from '../../features/timesheets/time-entry-form';
import { TimesheetReview } from '../../features/timesheets/review';
import type { TimeEntryResponse } from '../../lib/api/generated/types.gen';
import { ApiError } from '../../lib/api/http';
import { Button } from '../button';
import { Feedback, PageHeader } from '../page-surface';
import { useAuthMe } from '../use-auth-me';

type Change =
  | { kind: 'create'; date: string; input: EntryInput }
  | { kind: 'update'; entry: TimeEntryResponse; input: EntryInput }
  | { kind: 'remove'; id: string }
  | { kind: 'submit'; week: string };

function update(change: Change) {
  switch (change.kind) {
    case 'create': return createEntry({
      workDate: change.date, minutes: change.input.minutes,
      ...(change.input.taskId ? { taskId: change.input.taskId } : {}),
      ...(change.input.note ? { note: change.input.note } : {}),
    });
    case 'update': return updateEntry(change.entry.id, {
      minutes: change.input.minutes, note: change.input.note,
      ...(change.input.taskId !== (change.entry.task?.id ?? null) ? { taskId: change.input.taskId } : {}),
    });
    case 'remove': return removeEntry(change.id);
    case 'submit': return submitWeek(change.week);
  }
}

function editable(entry: TimeEntryResponse) {
  return entry.status === 'DRAFT' || entry.status === 'REJECTED';
}

function mutationError(error: unknown, t: ReturnType<typeof useTranslations<'Timesheets'>>) {
  const kind = error instanceof ApiError ? error.problem?.type?.split(':').at(-1) : undefined;
  switch (kind) {
    case 'timesheet-date-invalid': return t('dateInvalid');
    case 'timesheet-task-invalid': return t('taskInvalid');
    case 'timesheet-entry-locked': return t('locked');
    case 'timesheet-day-entry-exists': return t('alreadyExists');
    case 'timesheet-week-empty': return t('nothingToSubmit');
    default: return t('requestError');
  }
}

export function TimesheetsScreen() {
  const t = useTranslations('Timesheets');
  const format = useFormatter();
  const client = useQueryClient();
  const profile = useAuthMe();
  const [week, setWeek] = useState('');
  const [editor, setEditor] = useState<{ date: string; mode: 'edit' | 'remove' } | null>(null);
  const [notice, setNotice] = useState('');
  const query = useQuery({ queryKey: timesheetKeys.week(week), queryFn: () => getWeek(week) });
  const mutation = useMutation({
    mutationFn: async (change: Change) => { await update(change); },
    onSuccess: async (_, change) => {
      setEditor(null);
      setNotice(t(change.kind === 'submit' ? 'submitted' : change.kind === 'remove' ? 'removed' : 'saved'));
      await client.invalidateQueries({ queryKey: timesheetKeys.all });
    },
    onError: async (error) => {
      if (error instanceof ApiError && error.status === 409) await query.refetch();
    },
  });

  const dateText = (value: string) => format.dateTime(utcDate(value), { dateStyle: 'full', timeZone: 'UTC' });
  const data = query.data;

  function openEditor(next: typeof editor) {
    mutation.reset();
    setNotice('');
    setEditor(next);
  }

  function changeWeek(value: string) {
    openEditor(null);
    setWeek(value);
  }

  function saveEntry(date: string, entry: TimeEntryResponse | undefined, input: EntryInput) {
    mutation.mutate(entry ? { kind: 'update', entry, input } : { kind: 'create', date, input });
  }

  return (
    <>
      <PageHeader title={t('title')} description={t('description')} />
      {notice && <Feedback className="mt-4">{notice}</Feedback>}
      {mutation.isError && <Feedback tone="error" className="mt-4">{mutationError(mutation.error, t)}</Feedback>}
      <section aria-labelledby="timesheet-week" className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule pb-4">
          <h2 id="timesheet-week" className="section-title">{data ? t('weekOf', { date: dateText(data.week) }) : t('yourWeek')}</h2>
          <div className="flex flex-wrap gap-2">
            <Button disabled={!data || mutation.isPending} onClick={() => data && changeWeek(addDays(data.week, -7))}>{t('previous')}</Button>
            <Button disabled={!week || mutation.isPending} onClick={() => changeWeek('')}>{t('current')}</Button>
            <Button disabled={!data || mutation.isPending} onClick={() => data && changeWeek(addDays(data.week, 7))}>{t('next')}</Button>
          </div>
        </div>
        {query.isPending && <Feedback className="mt-4">{t('loading')}</Feedback>}
        {query.isError && <Feedback tone="error" className="mt-4">{t('requestError')}</Feedback>}
        {data && <>
          <ul className="ruled-list mt-4">
            {Array.from({ length: 7 }, (_, index) => addDays(data.week, index)).map((date) => {
              const entry = data.entries.find((item) => item.workDate === date);
              const day = data.days.find((item) => item.date === date);
              return (
                <li key={date} className="py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1 break-words">
                      <h3 className="font-semibold">{dateText(date)}</h3>
                      {entry
                        ? <p className="text-secondary">{entry.task?.title ?? t('noTask')}, {t('minuteCount', { count: entry.minutes })}, {t(entry.status)}</p>
                        : <p className="text-secondary text-ink-muted">{t('noEntry')}</p>}
                      {entry?.note && <p className="whitespace-pre-wrap text-secondary text-ink-muted">{entry.note}</p>}
                      {day?.exceeds && <p className="text-secondary text-late">{t('overrun', { logged: day.loggedMinutes, worked: day.workedMinutes })}</p>}
                    </div>
                    {(!entry || editable(entry)) && <div className="flex flex-wrap gap-2">
                      {entry ? <Button disabled={mutation.isPending} onClick={() => openEditor({ date, mode: 'edit' })}>{t('editEntry')}</Button> : <button type="button" disabled={mutation.isPending} onClick={() => openEditor({ date, mode: 'edit' })} className="min-h-11 px-1 text-sm font-semibold underline underline-offset-4 disabled:opacity-55">{t('addEntry')}</button>}
                      {entry && <Button disabled={mutation.isPending} onClick={() => openEditor({ date, mode: 'remove' })}>{t('removeEntry')}</Button>}
                    </div>}
                  </div>
                  {editor?.date === date && editor.mode === 'edit' && (!entry || editable(entry)) && (
                    <TimeEntryForm key={date} entry={entry} busy={mutation.isPending} onSave={(input) => saveEntry(date, entry, input)} onClose={() => openEditor(null)} />
                  )}
                  {editor?.date === date && editor.mode === 'remove' && entry && editable(entry) && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <Button variant="danger" disabled={mutation.isPending} onClick={() => mutation.mutate({ kind: 'remove', id: entry.id })}>{t('confirmRemove')}</Button>
                      <Button disabled={mutation.isPending} onClick={() => openEditor(null)}>{t('cancel')}</Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-secondary font-semibold">{t('total', { count: data.totalMinutes })}</p>
            <Button variant="primary" disabled={mutation.isPending || !data.entries.some(editable)} onClick={() => {
              setNotice('');
              mutation.mutate({ kind: 'submit', week: data.week });
            }}>{t('submit')}</Button>
          </div>
        </>}
      </section>
      {profile.data?.permissions.includes('timesheets:approve') && <TimesheetReview />}
    </>
  );
}
