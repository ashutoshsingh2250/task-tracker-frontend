'use client';

import { useFormMutation } from '../../lib/use-form-mutation';

import { TaskExpand } from '../task-expand';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { createEntry, getWeek, removeEntry, submitWeek, timesheetKeys, updateEntry } from '../../features/timesheets/api';
import { addDays, utcDate } from '../../features/timesheets/calendar';
import { TimeEntryForm, type EntryInput } from '../../features/timesheets/time-entry-form';
import { TimesheetReview } from '../../features/timesheets/review';
import type { TimeEntryResponse } from '../../lib/api/generated/types.gen';
import { ApiError } from '../../lib/api/http';
import { ActionIcon } from '../action-icon';
import { Button, IconButton } from '../button';
import { WorkDialog } from '../work-dialog';
import { Feedback, PageHeader } from '../page-surface';
import { useAuthMe } from '../use-auth-me';

const row = 'lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1.4fr)_7rem_7rem_11rem]';
const quietAction = 'min-h-11 px-1 text-sm font-semibold underline underline-offset-4 disabled:opacity-55';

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
  const mutation = useFormMutation({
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
    <div className="operations week-work">
      <PageHeader title={t('title')} description={t('description')}
        actions={data && <Button variant="primary" disabled={mutation.isPending || !data.entries.some(editable)} onClick={() => { setNotice(''); mutation.mutate({ kind: 'submit', week: data.week }); }}>{t('submit')}</Button>}
      />
      {notice && <Feedback className="mt-4">{notice}</Feedback>}
      {!editor && mutation.isError && <Feedback tone="error" className="mt-4">{mutationError(mutation.error, t)}</Feedback>}
      <section aria-labelledby="timesheet-week" className="mt-6">
        <div className="week-controls flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 id="timesheet-week" className="section-title">{data ? t('weekOf', { date: dateText(data.week) }) : t('yourWeek')}</h2>
            {data && <p className="mt-1 text-secondary font-semibold tabular-nums">{t('total', { count: data.totalMinutes })}</p>}
          </div>
          <div className="week-navigation">
            <IconButton aria-label={t('previous')} disabled={!data || mutation.isPending} onClick={() => data && changeWeek(addDays(data.week, -7))}><ActionIcon name="previous" /></IconButton>
            <Button disabled={!week || mutation.isPending} onClick={() => changeWeek('')}>{t('current')}</Button>
            <IconButton aria-label={t('next')} disabled={!data || mutation.isPending} onClick={() => data && changeWeek(addDays(data.week, 7))}><ActionIcon name="next" /></IconButton>
          </div>
        </div>
        {query.isPending && <Feedback className="mt-4">{t('loading')}</Feedback>}
        {query.isError && <Feedback tone="error" className="mt-4">{t('requestError')}</Feedback>}
        {data && <>
          {data.days.some((day) => day.exceeds) && <p className="week-alert">{t('mismatchCount', { count: data.days.filter((day) => day.exceeds).length })}</p>}
          <div className={`week-head mt-4 hidden gap-3 text-sm font-semibold text-ink-muted lg:grid ${row}`}>
            <span>{t('day')}</span><span>{t('logged')}</span><span>{t('worked')}</span><span>{t('state')}</span><span className="sr-only">{t('editEntry')}</span>
          </div>
          <ul className="week-lines">
            {Array.from({ length: 7 }, (_, index) => addDays(data.week, index)).map((date) => {
              const entry = data.entries.find((item) => item.workDate === date);
              const day = data.days.find((item) => item.date === date);
              const editing = editor?.date === date && editor.mode === 'edit' && (!entry || editable(entry));
              const form = editing ? <TimeEntryForm entry={entry} busy={mutation.isPending} presentation="sheet" onSave={(input) => saveEntry(date, entry, input)} onClose={() => openEditor(null)} /> : null;
              return (
                <li key={date} data-excess={day?.exceeds} data-empty={!entry} className="py-3">
                  <div className={`grid gap-2 ${row} lg:items-center`}>
                    <h3 className="font-semibold">{dateText(date)}</h3>
                    <p className="text-sm">{entry ? `${entry.task?.title ?? t('noTask')}, ${t('minuteCount', { count: entry.minutes })}` : <span className="text-ink-muted">{t('noEntry')}</span>}{entry?.task && <TaskExpand task={entry.task} />}</p>
                    <p className="text-sm tabular-nums"><span className="lg:hidden">{t('worked')} </span>{day ? t('minuteCount', { count: day.workedMinutes }) : '—'}</p>
                    <p className={entry ? 'text-sm' : 'hidden lg:block'}>{entry && t(entry.status)}</p>
                    {(!entry || editable(entry)) && <div className="flex flex-wrap gap-3">
                      {entry ? <button type="button" disabled={mutation.isPending} onClick={() => openEditor({ date, mode: 'edit' })} className={quietAction}>{t('editEntry')}</button> : <button type="button" disabled={mutation.isPending} onClick={() => openEditor({ date, mode: 'edit' })} className={quietAction}>{t('addEntry')}</button>}
                      {entry && <button type="button" disabled={mutation.isPending} onClick={() => openEditor({ date, mode: 'remove' })} className={quietAction}>{t('removeEntry')}</button>}
                    </div>}
                  </div>
                  {entry?.note && <p className="mt-1 whitespace-pre-wrap text-sm text-ink-muted">{entry.note}</p>}
                  {day?.exceeds && <p className="mt-2 text-sm text-late">{t('overrun', { logged: day.loggedMinutes, worked: day.workedMinutes })} {t('overrunAllowed')}</p>}
                  {editor?.date === date && (editing || (editor.mode === 'remove' && entry && editable(entry))) && (
                    <WorkDialog label={dateText(date)} close={() => openEditor(null)} busy={mutation.isPending}>
                      <h2>{dateText(date)}</h2>
                      {mutation.isError && <Feedback tone="error">{mutationError(mutation.error, t)}</Feedback>}
                      {editing ? form : <>
                        <p className="mt-4">{entry?.task?.title ?? t('noTask')}, {t('minuteCount', { count: entry?.minutes ?? 0 })}{entry?.task && <TaskExpand task={entry.task} />}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <Button variant="danger" disabled={mutation.isPending} onClick={() => entry && mutation.mutate({ kind: 'remove', id: entry.id })}>{t('confirmRemove')}</Button>
                      <Button disabled={mutation.isPending} onClick={() => openEditor(null)}>{t('cancel')}</Button>
                    </div>
                      </>}
                    </WorkDialog>
                  )}
                </li>
              );
            })}
          </ul>
        </>}
      </section>
      {profile.data?.permissions.includes('timesheets:approve') && <TimesheetReview />}
    </div>
  );
}
