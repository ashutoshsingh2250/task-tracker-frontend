'use client';

import { useFormMutation } from '../../lib/use-form-mutation';

import { ValidatedInput } from '../validated-input';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useRef, useState, type FormEvent } from 'react';
import { createTaskStatus, deactivateTaskStatus, fetchTaskStatuses, taskKeys, updateTaskStatus } from '../../features/tasks/api/tasks';
import type { TaskStatusResponse } from '../../lib/api/generated/types.gen';
import { ApiError } from '../../lib/api/http';
import { Button } from '../button';
import { AdminLocalNav } from '../admin-local-nav';
import { Feedback, PageHeader } from '../page-surface';

const categories = ['TODO', 'IN_PROGRESS', 'REVIEW', 'DONE'] as const;

function apiPosition(value: FormDataEntryValue | null) {
  const place = Number(value);
  return Number.isInteger(place) && place > 0 ? place - 1 : 0;
}

export function TaskStatusesAdminScreen() {
  const t = useTranslations('TaskStatuses');
  const client = useQueryClient();
  const statuses = useQuery({ queryKey: taskKeys.statuses(true), queryFn: () => fetchTaskStatuses(true) });
  const activeCount = statuses.data?.filter((status) => status.active).length ?? 0;
  const [editing, setEditing] = useState<TaskStatusResponse | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const createForm = useRef<HTMLFormElement>(null);
  const refresh = () => Promise.all([
    client.invalidateQueries({ queryKey: taskKeys.statuses() }),
    client.invalidateQueries({ queryKey: taskKeys.all }),
  ]);
  const mutationError = (cause: unknown) => {
    const code = cause instanceof ApiError ? cause.problem?.type?.split(/[:/]/).at(-1) : undefined;
    setMessage('');
    setError(code === 'task-status-name-taken' ? t('nameTaken') : code === 'task-status-limit-reached' ? t('limitReached')
      : code === 'task-status-in-use' ? t('inUse') : code === 'task-status-category-required' ? t('requiredCategory')
      : code === 'task-status-inactive' ? t('inactive') : cause instanceof ApiError && cause.status === 403 ? t('permissionDenied') : t('requestError'));
  };
  const create = useFormMutation({ mutationFn: createTaskStatus, onSuccess: async () => { setMessage(t('created')); setError(''); createForm.current?.reset(); await refresh(); }, onError: mutationError });
  const update = useFormMutation({ mutationFn: ({ id, input }: { id: string; input: { name: string; category: TaskStatusResponse['category']; position: number } }) => updateTaskStatus(id, input), onSuccess: async () => { setMessage(t('updated')); setError(''); setEditing(null); await refresh(); }, onError: mutationError });
  const deactivate = useFormMutation({ mutationFn: deactivateTaskStatus, onSuccess: async () => { setMessage(t('deactivated')); setError(''); setConfirmId(null); await refresh(); }, onError: mutationError });

  function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get('name') ?? '').trim();
    if (!name) return;
    setMessage(''); setError('');
    if (activeCount >= 20) return;
    create.mutate({ name, category: data.get('category') as TaskStatusResponse['category'], position: apiPosition(data.get('position')) });
  }

  function submitUpdate(event: FormEvent<HTMLFormElement>, status: TaskStatusResponse) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get('name') ?? '').trim();
    if (!name) return;
    setMessage(''); setError('');
    update.mutate({ id: status.id, input: { name, category: data.get('category') as TaskStatusResponse['category'], position: apiPosition(data.get('position')) } });
  }

  return <>
    <PageHeader title={t('title')} navigation={<AdminLocalNav current="taskStatuses" />} />
    <section className="mt-6" aria-labelledby="status-create-title">
      <h2 id="status-create-title" className="section-title">{t('create')}</h2>
      <form ref={createForm} onSubmit={submitCreate} className="mt-3 field-grid max-w-3xl sm:grid-cols-2">
        <label className="text-secondary font-semibold">{t('name')}<ValidatedInput name="name" required maxLength={50} className="form-control mt-2 block w-full font-normal" /></label>
        <label className="text-secondary font-semibold">{t('category')}<select name="category" defaultValue="TODO" className="form-control mt-2 block w-full font-normal">{categories.map((category) => <option key={category} value={category}>{t(`category_${category}`)}</option>)}</select></label>
        <label className="text-secondary font-semibold">{t('position')}<ValidatedInput key={activeCount} aria-describedby="position-hint" name="position" type="number" required min={1} max={20} defaultValue={Math.min(activeCount + 1, 20)} className="form-control mt-2 block w-full font-normal" /><span id="position-hint" className="mt-1 block text-meta font-normal text-ink-muted">{t('positionHint')}</span></label>
        <div className="flex items-end"><Button type="submit" variant="primary" disabled={create.isPending || activeCount >= 20}>{create.isPending ? t('saving') : t('save')}</Button></div>
      </form>
      {activeCount >= 20 && <Feedback>{t('limitReached')}</Feedback>}
    </section>
    {message && <Feedback className="mt-4">{message}</Feedback>}
    {error && <Feedback tone="error" className="mt-4">{error}</Feedback>}
    <section className="mt-7" aria-labelledby="status-list-title">
      <h2 id="status-list-title" className="section-title">{t('list')}</h2>
      {statuses.isPending ? <Feedback className="mt-3">{t('loading')}</Feedback>
        : statuses.isError ? <Feedback className="mt-3" tone="error">{t('requestError')}</Feedback>
        : <ul className="ruled-list mt-3">{[...statuses.data].sort((left, right) => left.position - right.position).map((status) => <li key={status.id} className="py-3">
          {editing?.id === status.id ? <form onSubmit={(event) => submitUpdate(event, status)} className="grid gap-3 sm:grid-cols-[1fr_1fr_7rem_auto_auto]">
            <label className="text-meta font-semibold">{t('name')}<ValidatedInput name="name" defaultValue={status.name} required maxLength={50} className="form-control mt-1 block w-full font-normal" /></label>
            <label className="text-meta font-semibold">{t('category')}<select name="category" defaultValue={status.category} className="form-control mt-1 block w-full font-normal">{categories.map((category) => <option key={category} value={category}>{t(`category_${category}`)}</option>)}</select></label>
            <label className="text-meta font-semibold">{t('position')}<ValidatedInput name="position" type="number" required min={1} max={20} defaultValue={status.position + 1} className="form-control mt-1 block w-full font-normal" /></label>
            <Button type="submit" variant="primary" disabled={update.isPending}>{t('save')}</Button><Button onClick={() => setEditing(null)}>{t('cancel')}</Button>
          </form> : <div className="flex flex-wrap items-center justify-between gap-3">
            <div><p className="font-semibold">{status.name}{!status.active && <span className="ms-2 text-meta text-ink-muted">{t('inactiveLabel')}</span>}</p><p className="text-meta text-ink-muted">{t(`category_${status.category}`)} · {t('positionValue', { position: status.position + 1 })}</p></div>
            {status.active && <div className="flex flex-wrap gap-2">{confirmId === status.id ? <><Button variant="danger" disabled={deactivate.isPending} onClick={() => deactivate.mutate(status.id)}>{t('confirmDeactivate')}</Button><Button onClick={() => setConfirmId(null)}>{t('cancel')}</Button></> : <><Button onClick={() => { setError(''); setMessage(''); setConfirmId(null); setEditing(status); }}>{t('edit')}</Button><Button variant="danger" onClick={() => { setError(''); setMessage(''); setConfirmId(status.id); }}>{t('deactivate')}</Button></>}</div>}
          </div>}
        </li>)}</ul>}
    </section>
  </>;
}
