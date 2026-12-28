'use client';

import { ValidatedInput, RecurrenceInput } from '../../../../components/validated-input';
import { Button } from '../../../../components/button';
import { PageHeader } from '../../../../components/page-surface';

import { useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { ApiError, apiRequest } from '../../../../lib/api/http';
import { createTask, taskKeys, useTaskStatuses } from '../../../../features/tasks/api/tasks';
import type { CreateTaskDto } from '../../../../lib/api/generated/types.gen';

export default function NewTaskForm({ onCreated }: { onCreated?: () => void }) {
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
  const reversed = startAt && dueAt && Date.parse(dueAt) < Date.parse(startAt);
  const submitting = useRef(false);
  const [assigneeId, setAssigneeId] = useState('');
  const [assigneeSearch, setAssigneeSearch] = useState('');
  const [assigneeSelected, setAssigneeSelected] = useState(false);
  const directoryQuery = useQuery({ queryKey: ['users', 'task-assignee', assigneeSearch], queryFn: () => apiRequest<{ items: Array<{ id: string; name: string }> }>(`/api/v1/users/directory?q=${encodeURIComponent(assigneeSearch.trim())}&limit=10`), enabled: assigneeSearch.trim().length > 0 && !assigneeSelected });
  const [recurrenceRule, setRecurrenceRule] = useState('');
  const [problem, setProblem] = useState('');
  const create = useMutation({
    onSettled: () => { submitting.current = false; },
        mutationFn: () => createTask({ title: title.trim(), description: description.trim() || null, priority, ...(statusId ? { statusId } : {}), ...(startAt ? { startAt: new Date(startAt).toISOString() } : {}), ...(dueAt ? { dueAt: new Date(dueAt).toISOString() } : {}), ...(assigneeId.trim() ? { assigneeId: assigneeId.trim() } : {}), ...(recurrenceRule.trim() ? { recurrenceRule: recurrenceRule.trim() as unknown as CreateTaskDto['recurrenceRule'] } : {}) }),
    onSuccess: async (task) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: taskKeys.all }),
        queryClient.invalidateQueries({ queryKey: ['reports', 'today'] }),
      ]);
      if (onCreated) onCreated();
      else router.replace(`/tasks/${encodeURIComponent(task.id)}`);
    },
    onError: (error) => setProblem(error instanceof ApiError && error.status === 403 ? t('forbidden') : error instanceof ApiError && error.status === 429 ? t('dailyLimit') : t('requestError')),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || !title.trim()) return;
    if (reversed) {
      const due = event.currentTarget.querySelector<HTMLInputElement>('[name="dueAt"]');
      const section = due?.closest('details');
      if (section) section.open = true;
      due?.focus({ preventScroll: true });
      requestAnimationFrame(() => due?.scrollIntoView({ block: 'center' }));
      return;
    }
    submitting.current = true;
    setProblem('');
    create.mutate();
  }

  return <div className="new-work">
    <PageHeader title={t(onCreated ? 'newTask' : 'createTask')} />
    <form onSubmit={submit} className="work-composer" aria-busy={create.isPending}
      data-modified={Boolean(title || description || statusId || dueAt || startAt || assigneeSearch || recurrenceRule || priority !== 'MEDIUM')}>
      <label className="block text-sm font-semibold">{t('taskTitle')}<ValidatedInput data-initial-focus required maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} className="form-control mt-2 w-full" /></label>
      <details open={!onCreated} className="assignment-fields">
        <summary>{t('assignment')}</summary>
      <label className="block text-sm font-semibold">{t('assigneeId')}<input value={assigneeSearch} onChange={(event) => { setAssigneeSearch(event.target.value); setAssigneeId(''); setAssigneeSelected(false); }} placeholder={t('assigneeSearch')} autoComplete="off" className="form-control mt-2 w-full" /></label>{assigneeSearch.trim() && <ul aria-label={t('assigneeSuggestions')} className="border border-rule bg-surface">{directoryQuery.isPending ? <li className="px-3 py-2 text-sm text-ink-muted">{t('loading')}</li> : directoryQuery.data?.items.length ? directoryQuery.data.items.map((person) => <li key={person.id}><button type="button" onClick={() => { setAssigneeId(person.id); setAssigneeSearch(person.name); setAssigneeSelected(true); }} className="min-h-11 w-full px-3 text-start text-sm hover:bg-paper">{person.name}</button></li>) : <li className="px-3 py-2 text-sm text-ink-muted">{t('noAssigneeMatches')}</li>}</ul>}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-semibold">{t('dueDate')}<ValidatedInput type="datetime-local" name="dueAt" relatedError={reversed ? t('dueBeforeStart') : undefined}
          value={dueAt} onChange={(event) => setDueAt(event.target.value)} className="form-control mt-2 w-full" /></label>
        <label className="block text-sm font-semibold">{t('status')}<select value={statusId} onChange={(event) => setStatusId(event.target.value)} className="form-control mt-2 w-full"><option value="">{t('defaultStatus')}</option>{statusesQuery.data?.map((status) => <option key={status.id} value={status.id}>{status.name}</option>)}</select></label>
      </div>
      </details>
      <details open={!onCreated} className="instruction-fields">
        <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">{t('instructions')}</summary>
        <div className="space-y-5 pt-3">
          <label className="block text-sm font-semibold">{t('description')}<textarea maxLength={5000} value={description} onChange={(event) => setDescription(event.target.value)} rows={6} className="form-control mt-2 w-full py-3 text-secondary leading-6" /></label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-semibold">{t('priority')}<select value={priority} onChange={(event) => setPriority(event.target.value as typeof priority)} className="form-control mt-2 w-full">{(['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const).map((value) => <option key={value} value={value}>{t(`priority_${value}`)}</option>)}</select></label>
            <label className="block text-sm font-semibold">{t('startDate')}<ValidatedInput type="datetime-local" value={startAt} onChange={(event) => setStartAt(event.target.value)} className="form-control mt-2 w-full" /></label>
          </div>
          <label className="block text-sm font-semibold">{t('recurrenceRule')}<RecurrenceInput value={recurrenceRule} onChange={setRecurrenceRule} /></label>
          <p className="text-sm text-ink-muted">{t('recurrenceHelp')}</p>
        </div>
      </details>
      <div className="task-actions">
      {problem && <p role="alert" className="border-s-2 border-flagged px-4 py-3 text-sm">{problem}</p>}
      <Button variant="primary" type="submit" disabled={create.isPending || !title.trim()}>{create.isPending ? t('saving') : t(onCreated ? 'addTask' : 'saveTask')}</Button>
      </div>
    </form>
  </div>;
}
