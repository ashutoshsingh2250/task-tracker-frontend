'use client';

import { TaskExpand } from './task-expand';
import { saveChange } from '../features/tasks/offline';
import type { MyContextResponse, SessionResponse } from '../lib/api/generated/types.gen';

import { useTaskLink } from './task-popup';
import { Button } from './button';
import { Feedback, PageHeader } from './page-surface';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ApiError, apiRequest } from '../lib/api/http';
import { archiveTask, createTask, fetchTasks, taskKeys, useTask, useTaskStatuses } from '../features/tasks/api/tasks';
import { StatusMark, PriorityMark } from './status-priority';
import type { UpdateTaskDto } from '../lib/api/generated/types.gen';
import { TaskCollaboration } from './task-collaboration';

function dateTimeLocal(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

export function TaskDetailScreen({ taskId, onArchived }: { taskId: string; onArchived?: () => void }) {
  const taskLink = useTaskLink();
  const format = useFormatter();
  const [statusChoice, setStatusChoice] = useState('');
  const t = useTranslations('Tasks');
  const router = useRouter();
  const queryClient = useQueryClient();
  const timezone = usePathname() === '/today'
    ? queryClient.getQueryData<MyContextResponse>(['users', 'my-context'])?.site?.timezone
    : undefined;
  const session = queryClient.getQueryData<SessionResponse>(['auth', 'session']);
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
    networkMode: 'always',
    mutationFn: (overrides: Partial<UpdateTaskDto> = {}) => saveChange(session!, { taskId, action: 'edit', input: { version: task!.version, ...(title === null ? {} : { title: title.trim() }), ...(description === null ? {} : { description: description.trim() || null }), ...(priority === null ? {} : { priority }), ...(assigneeId === undefined ? {} : { assigneeId }), ...(startAt === undefined ? {} : { startAt }), ...(dueAt === undefined ? {} : { dueAt }), ...(recurrenceRule === undefined ? {} : { recurrenceRule }), ...overrides } }),
    onSuccess: async (result) => {
      setProblem('');
      setStatusChoice('');
      if (!result) { setNotice(''); return; }
      const warning = result.warnings?.find((item) => item.code === 'open-subtasks');
      setNotice(warning ? `${t('saved')} ${t('openSubtasksWarning', { count: warning.openSubtaskCount })}` : t('saved'));
      setTitle(null); setDescription(null); setPriority(null); setAssigneeId(undefined); setAssigneeSearch(''); setAssigneeSelected(false); setStartAt(undefined); setDueAt(undefined); setRecurrenceRule(undefined);
      await queryClient.invalidateQueries({ queryKey: taskKeys.all });
      await queryClient.invalidateQueries({ queryKey: ['reports', 'today'] });
    },
    onError: (error) => setProblem(error instanceof ApiError && error.status === 409 ? t('conflict') : error instanceof ApiError && error.status === 403 ? t('forbidden') : t('requestError')),
  });
  const archive = useMutation({
    mutationFn: () => archiveTask(taskId, task!.version),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: taskKeys.all });
      await queryClient.invalidateQueries({ queryKey: ['reports', 'today'] });
      if (onArchived) onArchived();
      else router.replace('/tasks');
    },
    onError: (error) => setProblem(error instanceof ApiError && error.status === 409 ? t('conflict') : t('requestError')),
  });

  if (taskQuery.isPending) return <Feedback>{t('loading')}</Feedback>;
  if (taskQuery.isError || !task) return <div><p role="alert" className="border-s-2 border-flagged px-4 py-3 text-sm">{taskQuery.error instanceof ApiError && taskQuery.error.status === 404 ? t('unavailable') : taskQuery.error instanceof ApiError && taskQuery.error.status === 403 ? t('forbidden') : t('requestError')}</p><Link href="/tasks" className="mt-4 inline-block min-h-11 py-3 text-sm underline">{t('backToTasks')}</Link></div>;

  const category = task.status.category === 'DONE' ? 'done' : task.status.category === 'REVIEW' ? 'review' : task.status.category === 'IN_PROGRESS' ? 'progress' : 'todo';
  return <div className="task-record">
    <PageHeader title={task.title} actions={<div className="flex flex-wrap items-center gap-3">{onArchived && <TaskExpand task={task} />}<StatusMark category={category}>{task.status.name}</StatusMark><PriorityMark priority={task.priority.toLowerCase() as 'low' | 'medium' | 'high' | 'urgent'} label={t(`priority_${task.priority}`)} /></div>} />
    {problem && <Feedback tone="error" className="mt-4">{problem}</Feedback>}
    {notice && <p role="status" className="mt-4 border-s-2 border-in-field px-4 py-3 text-sm">{notice}</p>}
    <div className="record-spread">
      <form onSubmit={(event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setProblem(''); update.mutate(statusChoice ? { statusId: statusChoice } : {}); }} className="record-fields"
        data-modified={dirty || Boolean(statusChoice || subtaskTitle)} aria-busy={update.isPending || archive.isPending}>
        <p className="font-semibold">{task.dueAt ? t('dueDate') + ' ' + format.dateTime(new Date(task.dueAt), { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23', timeZone: timezone }) : t('noDueDate')}</p>
        {onArchived && task.description && <p className="whitespace-pre-wrap">{task.description}</p>}
        <label className="block text-sm font-semibold">{t('status')}<select value={statusChoice || task.status.id} onChange={(event) => { setProblem(''); setStatusChoice(event.target.value === task.status.id ? '' : event.target.value); }} className="form-control mt-2 w-full">{(statusesQuery.data ?? []).map((status) => <option key={status.id} value={status.id}>{status.name}</option>)}</select></label>
        <Button type="button" variant="primary" className="justify-self-start" disabled={!statusChoice || update.isPending}
          onClick={() => update.mutate({ statusId: statusChoice })}>{t('saveStatus')}</Button>
        {!task.parentId && <details open={!onArchived || !!task.subtaskCount} className="subtask-disclosure">
          <summary id="subtasks-heading" className="section-title">{t('subtasks')}</summary><p className="mt-2 text-sm text-ink-muted">{task.subtaskCount} ({task.openSubtaskCount} {t('open')})</p>{subtasksQuery.isError ? <Feedback tone="error" className="mt-2">{t('requestError')}</Feedback> : <ul className="mt-2 divide-y divide-rule">{(subtasksQuery.data?.items ?? []).map((subtask) => <li key={subtask.id} className="flex items-center justify-between gap-2 py-2"><Link {...taskLink(subtask.id)} className="break-words text-sm underline-offset-4 hover:underline">{subtask.title}</Link><TaskExpand task={subtask} /></li>)}</ul>}<div className="mt-3 flex flex-wrap gap-2"><label className="sr-only" htmlFor="subtask-title">{t('subtaskTitle')}</label><input id="subtask-title" value={subtaskTitle} onChange={(event) => setSubtaskTitle(event.target.value)} maxLength={200} className="form-control min-w-0 flex-1 text-sm" placeholder={t('subtaskTitle')} /><Button type="button" variant="secondary" onClick={() => { setProblem(''); if (subtaskTitle.trim()) subtaskMutation.mutate(); }} disabled={subtaskMutation.isPending || !subtaskTitle.trim()}>{subtaskMutation.isPending ? t('saving') : t('addSubtask')}</Button></div></details>}
        <details open={!onArchived} className="popup-editor">
          <summary>{t('moreDetails')}</summary>
        <div className="record-summary">
          <details>
            <summary>{t('editTitle')}</summary>
            <label className="block text-sm font-semibold">{t('taskTitle')}<input maxLength={200} required value={title ?? task.title} onChange={(event) => setTitle(event.target.value)} className="form-control mt-2 w-full font-display text-section" /></label>
          </details>
          <label className="block text-sm font-semibold">{t('description')}<textarea maxLength={5000} value={description ?? task.description ?? ''} onChange={(event) => setDescription(event.target.value)} rows={5} className="form-control mt-2 w-full py-3 text-sm leading-6" /></label>
        </div>
        <section className="assignment-fields">
          <h2>{t('assignment')}</h2>
        <label className="block text-sm font-semibold">{t('assigneeId')}<input value={assigneeSearch || (assigneeId === undefined && task.assigneeId ? task.assigneeId : '')} onChange={(event) => { setAssigneeSearch(event.target.value); setAssigneeId(null); setAssigneeSelected(false); }} placeholder={t('assigneeSearch')} autoComplete="off" className="form-control mt-2 w-full" /></label>
        {assigneeSearch.trim() && <ul aria-label={t('assigneeSuggestions')} className="border border-rule bg-surface">{directoryQuery.isPending ? <li className="px-3 py-2 text-sm text-ink-muted">{t('loading')}</li> : directoryQuery.data?.items.length ? directoryQuery.data.items.map((person) => <li key={person.id}><button type="button" onClick={() => { setAssigneeId(person.id); setAssigneeSearch(person.name); setAssigneeSelected(true); }} className="min-h-11 w-full px-3 text-start text-sm hover:bg-paper">{person.name}</button></li>) : <li className="px-3 py-2 text-sm text-ink-muted">{t('noAssigneeMatches')}</li>}</ul>}
        <label className="block text-sm font-semibold">{t('dueDate')}<input type="datetime-local" value={dueAt !== undefined ? dateTimeLocal(dueAt) : dateTimeLocal(task.dueAt)} onChange={(event) => setDueAt(event.target.value ? new Date(event.target.value).toISOString() : null)} className="form-control mt-2 w-full" /></label>
        </section>
        <div className="border-y border-rule py-3">
          <div className="space-y-5 pt-3">
            <label className="block text-sm font-semibold">{t('priority')}<select value={priority ?? task.priority} onChange={(event) => setPriority(event.target.value as UpdateTaskDto['priority'])} className="form-control mt-2 w-full">{(['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const).map((value) => <option key={value} value={value}>{t(`priority_${value}`)}</option>)}</select></label>
            <label className="block text-sm font-semibold">{t('startDate')}<input type="datetime-local" value={startAt !== undefined ? dateTimeLocal(startAt) : dateTimeLocal(task.startAt)} onChange={(event) => setStartAt(event.target.value ? new Date(event.target.value).toISOString() : null)} className="form-control mt-2 w-full" /></label>
            <div>
              <h2 className="text-sm font-semibold">{t('recurrence')}</h2>
              <p className="mt-2 text-sm text-ink-muted">{task.recurrenceRule ?? t('notRecurring')}</p>
              {task.recurrenceSourceId && <p className="mt-1 text-sm text-ink-muted">{t('occurrenceOf', { id: task.recurrenceSourceId })}</p>}
              {!task.recurrenceSourceId && !task.parentId && <><label className="mt-3 block text-sm font-semibold">{t('recurrenceRule')}<input value={recurrenceRule !== undefined ? recurrenceRule ?? '' : task.recurrenceRule ?? ''} onChange={(event) => { setRecurrenceProblem(''); setRecurrenceRule(event.target.value || null); }} placeholder="FREQ=WEEKLY;BYDAY=MO,WE,FR" maxLength={200} aria-invalid={Boolean(recurrenceProblem)} className="form-control mt-2 w-full font-mono text-sm" /></label><p className="mt-1 text-sm text-ink-muted">{t('recurrenceHelp')}</p><Button type="button" onClick={() => { if (recurrenceRule?.trim() && !/^(?:RRULE:)?FREQ=(DAILY|WEEKLY|MONTHLY)(?:;[A-Z]+=[A-Z0-9,+-]+)*$/i.test(recurrenceRule.trim())) { setRecurrenceProblem(t('recurrenceFormatError')); return; } setRecurrenceProblem(''); update.mutate(statusChoice ? { statusId: statusChoice } : {}); }} disabled={update.isPending || recurrenceRule === undefined}>{update.isPending ? t('saving') : t('saveRecurrence')}</Button>{recurrenceProblem && <p role="alert" className="mt-2 text-sm text-flagged">{recurrenceProblem}</p>}</>}
            </div>
          </div>
        </div>
        <div className="task-actions"><Button type="submit" variant="primary" disabled={update.isPending || !dirty || (title ?? task.title).trim() === ''}>{update.isPending ? t('saving') : t('saveChanges')}</Button><Button type="button" onClick={() => { if (window.confirm(t('archiveConfirm'))) archive.mutate(); }} disabled={archive.isPending}>{archive.isPending ? t('saving') : t('archive')}</Button></div>
        </details>
      </form>
      <details open={!onArchived} className="record-discussion">
        <summary>{t('notesFiles')}</summary>
        <TaskCollaboration taskId={task.id} watching={task.watching} />
      </details>
    </div>
  </div>;
}
