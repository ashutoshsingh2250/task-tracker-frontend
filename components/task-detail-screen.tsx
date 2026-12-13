'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ApiError, apiRequest } from '../lib/api/http';
import { archiveTask, createTask, fetchTasks, taskKeys, updateTask, useTask, useTaskStatuses } from '../features/tasks/api/tasks';
import { StatusMark, PriorityMark } from './status-priority';
import type { UpdateTaskDto } from '../lib/api/generated/types.gen';
import { TaskCollaboration } from './task-collaboration';

function dateTimeLocal(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

export function TaskDetailScreen({ taskId }: { taskId: string }) {
  const t = useTranslations('Tasks');
  const router = useRouter();
  const queryClient = useQueryClient();
  const taskQuery = useTask(taskId);
  const statusesQuery = useTaskStatuses();
  const [title, setTitle] = useState<string | null>(null);
  const [description, setDescription] = useState<string | null>(null);
  const [problem, setProblem] = useState('');
  const [notice, setNotice] = useState('');
  const [priority, setPriority] = useState<UpdateTaskDto['priority'] | null>(null);
  const [assigneeId, setAssigneeId] = useState<string | null | undefined>(undefined);
  const [assigneeSearch, setAssigneeSearch] = useState('');
  const [assigneeSelected, setAssigneeSelected] = useState(false);
  const directoryQuery = useQuery({ queryKey: ['users', 'task-assignee', assigneeSearch], queryFn: () => apiRequest<{ items: Array<{ id: string; name: string }> }>(`/api/v1/users/directory?q=${encodeURIComponent(assigneeSearch.trim())}&limit=10`), enabled: assigneeSearch.trim().length > 0 && !assigneeSelected });
  const [startAt, setStartAt] = useState<string | null | undefined>(undefined);
  const [dueAt, setDueAt] = useState<string | null | undefined>(undefined);
  const [recurrenceRule, setRecurrenceRule] = useState<string | null | undefined>(undefined);
  const [recurrenceProblem, setRecurrenceProblem] = useState('');
  const [subtaskTitle, setSubtaskTitle] = useState('');

  const subtasksQuery = useQuery({ queryKey: taskKeys.list({ parentId: taskId, archived: 'exclude', limit: '50' }), queryFn: () => fetchTasks({ parentId: taskId, archived: 'exclude', limit: '50' }) });
  const subtaskMutation = useMutation({
    mutationFn: () => createTask({ title: subtaskTitle.trim(), parentId: taskId }),
    onSuccess: async () => { setSubtaskTitle(''); await queryClient.invalidateQueries({ queryKey: taskKeys.list({ parentId: taskId, archived: 'exclude', limit: '50' }) }); await queryClient.invalidateQueries({ queryKey: taskKeys.detail(taskId) }); },
    onError: (error) => setProblem(error instanceof ApiError && error.status === 409 ? t('subtaskLimit') : t('requestError')),
  });
  const task = taskQuery.data;
  const dirty = title !== null || description !== null || priority !== null || assigneeId !== undefined || startAt !== undefined || dueAt !== undefined || recurrenceRule !== undefined;
  const update = useMutation({
    mutationFn: (overrides: Partial<UpdateTaskDto> = {}) => updateTask(taskId, { version: task!.version, ...(title === null ? {} : { title: title.trim() }), ...(description === null ? {} : { description: description.trim() || null }), ...(priority === null ? {} : { priority }), ...(assigneeId === undefined ? {} : { assigneeId }), ...(startAt === undefined ? {} : { startAt }), ...(dueAt === undefined ? {} : { dueAt }), ...(recurrenceRule === undefined ? {} : { recurrenceRule }), ...overrides }),
    onSuccess: async () => { setProblem(''); setNotice(t('saved')); setTitle(null); setDescription(null); setPriority(null); setAssigneeId(undefined); setAssigneeSearch(''); setAssigneeSelected(false); setStartAt(undefined); setDueAt(undefined); setRecurrenceRule(undefined); await queryClient.invalidateQueries({ queryKey: taskKeys.detail(taskId) }); await queryClient.invalidateQueries({ queryKey: taskKeys.lists() }); },
    onError: (error) => setProblem(error instanceof ApiError && error.status === 409 ? t('conflict') : error instanceof ApiError && error.status === 403 ? t('forbidden') : t('requestError')),
  });
  const archive = useMutation({
    mutationFn: () => archiveTask(taskId, task!.version),
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: taskKeys.all }); router.push('/tasks'); },
    onError: (error) => setProblem(error instanceof ApiError && error.status === 409 ? t('conflict') : t('requestError')),
  });

  if (taskQuery.isPending) return <main className="mx-auto max-w-4xl px-4 py-8 text-sm text-ink-muted">{t('loading')}</main>;
  if (taskQuery.isError || !task) return <main className="mx-auto max-w-4xl px-4 py-8"><p role="alert" className="border-s-2 border-flagged px-4 py-3 text-sm">{taskQuery.error instanceof ApiError && taskQuery.error.status === 404 ? t('unavailable') : taskQuery.error instanceof ApiError && taskQuery.error.status === 403 ? t('forbidden') : t('requestError')}</p><Link href="/tasks" className="mt-4 inline-block min-h-11 py-3 text-sm underline">{t('backToTasks')}</Link></main>;

  const category = task.status.category === 'DONE' ? 'done' : task.status.category === 'REVIEW' ? 'review' : task.status.category === 'IN_PROGRESS' ? 'progress' : 'todo';
  return <main className="mx-auto min-h-dvh max-w-4xl px-4 pb-16 pt-8 text-ink sm:px-7">
    <Link href="/tasks" className="inline-flex min-h-11 items-center text-sm underline underline-offset-4">{t('backToTasks')}</Link>
    <header className="mt-3 border-b border-rule pb-5"><p className="text-xs text-ink-muted">{task.id}</p><div className="mt-3 flex flex-wrap items-center gap-3"><StatusMark category={category}>{task.status.name}</StatusMark><PriorityMark priority={task.priority.toLowerCase() as 'low' | 'medium' | 'high' | 'urgent'} /></div></header>
    <form onSubmit={(event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setProblem(''); update.mutate({}); }} className="space-y-5 border-b border-rule py-6">
      <label className="block text-sm font-semibold">{t('taskTitle')}<input maxLength={200} required value={title ?? task.title} onChange={(event) => setTitle(event.target.value)} className="mt-2 h-12 w-full border border-rule bg-paper px-3 font-display text-section" /></label>
      <label className="block text-sm font-semibold">{t('description')}<textarea maxLength={5000} value={description ?? task.description ?? ''} onChange={(event) => setDescription(event.target.value)} rows={5} className="mt-2 w-full border border-rule bg-paper p-3 text-sm leading-6" /></label>
      <label className="block text-sm">{t('priority')}<select value={priority ?? task.priority} onChange={(event) => setPriority(event.target.value as UpdateTaskDto['priority'])} className="mt-1 h-11 border border-rule bg-paper px-3">{(['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const).map((value) => <option key={value} value={value}>{t(`priority_${value}`)}</option>)}</select></label>
      <label className="block text-sm">{t('assigneeId')}<input value={assigneeSearch || (assigneeId === undefined && task.assigneeId ? task.assigneeId : '')} onChange={(event) => { setAssigneeSearch(event.target.value); setAssigneeId(null); setAssigneeSelected(false); }} placeholder={t('assigneeSearch')} autoComplete="off" className="mt-1 h-11 w-full border border-rule bg-paper px-3" /></label>{assigneeSearch.trim() && <ul aria-label={t('assigneeSuggestions')} className="border border-rule bg-surface">{directoryQuery.isPending ? <li className="px-3 py-2 text-sm text-ink-muted">{t('loading')}</li> : directoryQuery.data?.items.length ? directoryQuery.data.items.map((person) => <li key={person.id}><button type="button" onClick={() => { setAssigneeId(person.id); setAssigneeSearch(person.name); setAssigneeSelected(true); }} className="min-h-11 w-full px-3 text-start text-sm hover:bg-paper">{person.name}</button></li>) : <li className="px-3 py-2 text-sm text-ink-muted">{t('noAssigneeMatches')}</li>}</ul>}
      <label className="block text-sm">{t('startDate')}<input type="datetime-local" value={startAt !== undefined ? dateTimeLocal(startAt) : dateTimeLocal(task.startAt)} onChange={(event) => setStartAt(event.target.value ? new Date(event.target.value).toISOString() : null)} className="mt-1 h-11 w-full border border-rule bg-paper px-3" /></label>
      <label className="block text-sm">{t('dueDate')}<input type="datetime-local" value={dueAt !== undefined ? dateTimeLocal(dueAt) : dateTimeLocal(task.dueAt)} onChange={(event) => setDueAt(event.target.value ? new Date(event.target.value).toISOString() : null)} className="mt-1 h-11 w-full border border-rule bg-paper px-3" /></label>
      <dl className="grid gap-2 border-y border-rule py-4 text-sm sm:grid-cols-2"><dt className="text-ink-muted">{t('assignee')}</dt><dd>{task.assigneeId ?? t('unassigned')}</dd><dt className="text-ink-muted">{t('subtasks')}</dt><dd>{task.subtaskCount} ({task.openSubtaskCount} {t('open')})</dd></dl>
      {!task.parentId && <section className="border-y border-rule py-4"><h2 className="text-sm font-semibold">{t('subtasks')}</h2>{subtasksQuery.isError ? <p role="alert" className="mt-2 text-sm text-flagged">{t('requestError')}</p> : <ul className="mt-2 divide-y divide-rule">{(subtasksQuery.data?.items ?? []).map((subtask) => <li key={subtask.id} className="py-2"><Link href={`/tasks/${encodeURIComponent(subtask.id)}`} className="text-sm underline-offset-4 hover:underline">{subtask.title}</Link></li>)}</ul>}<div className="mt-3 flex flex-wrap gap-2"><label className="sr-only" htmlFor="subtask-title">{t('subtaskTitle')}</label><input id="subtask-title" value={subtaskTitle} onChange={(event) => setSubtaskTitle(event.target.value)} maxLength={200} className="h-11 min-w-0 flex-1 border border-rule bg-paper px-3 text-sm" placeholder={t('subtaskTitle')} /><button type="button" onClick={() => { setProblem(''); if (subtaskTitle.trim()) subtaskMutation.mutate(); }} disabled={subtaskMutation.isPending || !subtaskTitle.trim()} className="min-h-11 border border-ink px-3 text-sm font-semibold disabled:opacity-50">{subtaskMutation.isPending ? t('saving') : t('addSubtask')}</button></div></section>}
      <label className="block text-sm">{t('status')}<select value={task.status.id} onChange={(event) => { setProblem(''); update.mutate({ statusId: event.target.value }); }} className="mt-1 h-11 border border-rule bg-paper px-3">{(statusesQuery.data ?? []).map((status) => <option key={status.id} value={status.id}>{status.name}</option>)}</select></label>
      <div className="flex flex-wrap gap-3"><button type="submit" disabled={update.isPending || !dirty || (title ?? task.title).trim() === ''} className="min-h-11 border border-ink bg-ink px-4 text-sm font-semibold text-surface disabled:opacity-50">{update.isPending ? t('saving') : t('saveChanges')}</button><button type="button" onClick={() => { if (window.confirm(t('archiveConfirm'))) archive.mutate(); }} disabled={archive.isPending} className="min-h-11 border border-rule px-4 text-sm font-semibold">{archive.isPending ? t('saving') : t('archive')}</button></div>
    </form>
    {problem && <p role="alert" className="mt-4 border-s-2 border-flagged px-4 py-3 text-sm">{problem}</p>}{notice && <p role="status" className="mt-4 border-s-2 border-in-field px-4 py-3 text-sm">{notice}</p>}
    <section className="border-b border-rule py-6"><h2 className="font-display text-section font-semibold">{t('recurrence')}</h2><p className="mt-2 text-sm text-ink-muted">{task.recurrenceRule ?? t('notRecurring')}</p>{task.recurrenceSourceId && <p className="mt-1 text-sm text-ink-muted">{t('occurrenceOf', { id: task.recurrenceSourceId })}</p>}{!task.recurrenceSourceId && !task.parentId && <><label className="mt-3 block text-sm">{t('recurrenceRule')}<input value={recurrenceRule !== undefined ? recurrenceRule ?? '' : task.recurrenceRule ?? ''} onChange={(event) => { setRecurrenceProblem(''); setRecurrenceRule(event.target.value || null); }} placeholder="FREQ=WEEKLY;BYDAY=MO,WE,FR" maxLength={200} aria-invalid={Boolean(recurrenceProblem)} className="mt-1 h-11 w-full border border-rule bg-paper px-3 font-mono text-sm" /></label><p className="mt-1 text-sm text-ink-muted">{t('recurrenceHelp')}</p><button type="button" onClick={() => { if (recurrenceRule?.trim() && !/^(?:RRULE:)?FREQ=(DAILY|WEEKLY|MONTHLY)(?:;[A-Z]+=[A-Z0-9,+-]+)*$/i.test(recurrenceRule.trim())) { setRecurrenceProblem(t('recurrenceFormatError')); return; } setRecurrenceProblem(''); update.mutate({}); }} disabled={update.isPending || recurrenceRule === undefined} className="mt-3 min-h-11 border border-ink px-4 text-sm font-semibold disabled:opacity-50">{update.isPending ? t('saving') : t('saveRecurrence')}</button>{recurrenceProblem && <p role="alert" className="mt-2 text-sm text-flagged">{recurrenceProblem}</p>}</>}</section>
    <TaskCollaboration taskId={task.id} watching={task.watching} />
  </main>;
}
