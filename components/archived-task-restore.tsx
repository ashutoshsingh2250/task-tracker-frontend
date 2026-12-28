'use client';

import { useFormMutation } from '../lib/use-form-mutation';

import { Feedback, PageHeader } from './page-surface';
import { Button } from './button';

import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { ApiError } from '../lib/api/http';
import { fetchTask, taskKeys, restoreTask } from '../features/tasks/api/tasks';

export function ArchivedTaskRestore({ taskId }: { taskId: string }) {
  const t = useTranslations('Tasks');
  const router = useRouter();
  const queryClient = useQueryClient();
  const taskQuery = useQuery({ queryKey: taskKeys.detail(taskId), queryFn: () => fetchTask(taskId) });
  const [problem, setProblem] = useState('');
  const restore = useFormMutation({
    mutationFn: () => restoreTask(taskId, taskQuery.data!.version),
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: taskKeys.all }); router.push(`/tasks/${encodeURIComponent(taskId)}`); },
    onError: (error) => setProblem(error instanceof ApiError && error.status === 409 ? t('conflict') : t('requestError')),
  });
  if (taskQuery.isPending) return <Feedback>{t('loading')}</Feedback>;
  if (taskQuery.isError || !taskQuery.data?.archivedAt) return <Feedback tone="error">{t('unavailable')}</Feedback>;
  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); setProblem(''); restore.mutate(); }
  return <><PageHeader title={t('restoreTask')} description={taskQuery.data.title} /><form onSubmit={submit} className="mt-6"><Button type="submit" variant="primary" disabled={restore.isPending}>{restore.isPending ? t('saving') : t('restore')}</Button>{problem && <p role="alert" className="mt-4 text-sm text-flagged">{problem}</p>}</form></>;
}
