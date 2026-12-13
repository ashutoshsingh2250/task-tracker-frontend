'use client';

import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { ApiError, apiRequest } from '../../../../lib/api/http';
import { createTask, taskKeys, useTaskStatuses } from '../../../../features/tasks/api/tasks';
import type { CreateTaskDto } from '../../../../lib/api/generated/types.gen';

export default function NewTaskPage() {
  const t = useTranslations('Tasks');
  const router = useRouter();
  const queryClient = useQueryClient();
  const statusesQuery = useTaskStatuses();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'>('MEDIUM');
  const [statusId, setStatusId] = useState('');
  const [startAt, setStartAt] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [assigneeSearch, setAssigneeSearch] = useState('');
  const [assigneeSelected, setAssigneeSelected] = useState(false);
  const directoryQuery = useQuery({ queryKey: ['users', 'task-assignee', assigneeSearch], queryFn: () => apiRequest<{ items: Array<{ id: string; name: string }> }>(`/api/v1/users/directory?q=${encodeURIComponent(assigneeSearch.trim())}&limit=10`), enabled: assigneeSearch.trim().length > 0 && !assigneeSelected });
  const [recurrenceRule, setRecurrenceRule] = useState('');
  const [recurrenceProblem, setRecurrenceProblem] = useState('');
  const [problem, setProblem] = useState('');
  const create = useMutation({
        mutationFn: () => createTask({ title: title.trim(), description: description.trim() || null, priority, ...(statusId ? { statusId } : {}), ...(startAt ? { startAt: new Date(startAt).toISOString() } : {}), ...(dueAt ? { dueAt: new Date(dueAt).toISOString() } : {}), ...(assigneeId.trim() ? { assigneeId: assigneeId.trim() } : {}), ...(recurrenceRule.trim() ? { recurrenceRule: recurrenceRule.trim() as unknown as CreateTaskDto['recurrenceRule'] } : {}) }),
    onSuccess: async (task) => { await queryClient.invalidateQueries({ queryKey: taskKeys.all }); router.push(`/tasks/${encodeURIComponent(task.id)}`); },
    onError: (error) => setProblem(error instanceof ApiError && error.status === 403 ? t('forbidden') : error instanceof ApiError && error.status === 429 ? t('dailyLimit') : t('requestError')),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProblem('');
    if (recurrenceRule.trim() && !/^(?:RRULE:)?FREQ=(DAILY|WEEKLY|MONTHLY)(?:;[A-Z]+=[A-Z0-9,+-]+)*$/i.test(recurrenceRule.trim())) { setRecurrenceProblem(t('recurrenceFormatError')); return; }
    setRecurrenceProblem('');
    create.mutate();
  }

  return <main className="mx-auto min-h-dvh max-w-3xl px-4 pb-16 pt-8 text-ink sm:px-7">
    <button type="button" onClick={() => router.back()} className="min-h-11 text-sm underline underline-offset-4">{t('backToTasks')}</button>
    <h1 className="mt-3 border-b border-rule pb-5 font-display text-title font-bold">{t('createTask')}</h1>
    <form onSubmit={submit} className="mt-6 space-y-5">
      <label className="block text-sm font-semibold">{t('taskTitle')}<input required maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} className="mt-2 h-12 w-full border border-rule bg-paper px-3" /></label>
      <label className="block text-sm font-semibold">{t('description')}<textarea maxLength={5000} value={description} onChange={(event) => setDescription(event.target.value)} rows={6} className="mt-2 w-full border border-rule bg-paper p-3 text-sm leading-6" /></label>
      <div className="grid gap-4 sm:grid-cols-2"><label className="block text-sm font-semibold">{t('priority')}<select value={priority} onChange={(event) => setPriority(event.target.value as typeof priority)} className="mt-2 h-11 w-full border border-rule bg-paper px-3">{(['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const).map((value) => <option key={value} value={value}>{t(`priority_${value}`)}</option>)}</select></label><label className="block text-sm font-semibold">{t('status')}<select value={statusId} onChange={(event) => setStatusId(event.target.value)} className="mt-2 h-11 w-full border border-rule bg-paper px-3"><option value="">{t('defaultStatus')}</option>{statusesQuery.data?.map((status) => <option key={status.id} value={status.id}>{status.name}</option>)}</select></label></div>
      <label className="block text-sm">{t('assigneeId')}<input value={assigneeSearch} onChange={(event) => { setAssigneeSearch(event.target.value); setAssigneeId(''); setAssigneeSelected(false); }} placeholder={t('assigneeSearch')} autoComplete="off" className="mt-1 h-11 w-full border border-rule bg-paper px-3" /></label>{assigneeSearch.trim() && <ul aria-label={t('assigneeSuggestions')} className="border border-rule bg-surface">{directoryQuery.isPending ? <li className="px-3 py-2 text-sm text-ink-muted">{t('loading')}</li> : directoryQuery.data?.items.length ? directoryQuery.data.items.map((person) => <li key={person.id}><button type="button" onClick={() => { setAssigneeId(person.id); setAssigneeSearch(person.name); setAssigneeSelected(true); }} className="min-h-11 w-full px-3 text-start text-sm hover:bg-paper">{person.name}</button></li>) : <li className="px-3 py-2 text-sm text-ink-muted">{t('noAssigneeMatches')}</li>}</ul>}
      <div className="grid gap-4 sm:grid-cols-2"><label className="block text-sm">{t('startDate')}<input type="datetime-local" value={startAt} onChange={(event) => setStartAt(event.target.value)} className="mt-1 h-11 w-full border border-rule bg-paper px-3" /></label><label className="block text-sm">{t('dueDate')}<input type="datetime-local" value={dueAt} onChange={(event) => setDueAt(event.target.value)} className="mt-1 h-11 w-full border border-rule bg-paper px-3" /></label></div>
      <label className="block text-sm">{t('recurrenceRule')}<input value={recurrenceRule} onChange={(event) => { setRecurrenceProblem(''); setRecurrenceRule(event.target.value); }} placeholder="FREQ=WEEKLY;BYDAY=MO,WE,FR" maxLength={200} aria-invalid={Boolean(recurrenceProblem)} className="mt-1 h-11 w-full border border-rule bg-paper px-3 font-mono text-sm" /></label>
      <p className="text-sm text-ink-muted">{t('recurrenceHelp')}</p>
      {recurrenceProblem && <p role="alert" className="text-sm text-flagged">{recurrenceProblem}</p>}
      {problem && <p role="alert" className="border-s-2 border-flagged px-4 py-3 text-sm">{problem}</p>}
      <button type="submit" disabled={create.isPending || !title.trim()} className="min-h-11 border border-ink bg-ink px-5 text-sm font-semibold text-surface disabled:opacity-50">{create.isPending ? t('saving') : t('saveTask')}</button>
    </form>
  </main>;
}
