'use client';

import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
  const restore = useMutation({
    mutationFn: () => restoreTask(taskId, taskQuery.data!.version),
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: taskKeys.all }); router.push(`/tasks/${encodeURIComponent(taskId)}`); },
    onError: (error) => setProblem(error instanceof ApiError && error.status === 409 ? t('conflict') : t('requestError')),
  });
  if (taskQuery.isPending) return <main className="mx-auto max-w-3xl px-4 py-8 text-sm text-ink-muted">{t('loading')}</main>;
  if (taskQuery.isError || !taskQuery.data?.archivedAt) return <main className="mx-auto max-w-3xl px-4 py-8"><p role="alert" className="text-sm text-flagged">{t('unavailable')}</p></main>;
  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); setProblem(''); restore.mutate(); }
  return <main className="mx-auto min-h-dvh max-w-3xl px-4 py-8 text-ink sm:px-7"><h1 className="border-b border-rule pb-5 font-display text-title font-bold">{t('restoreTask')}</h1><p className="py-5 text-sm">{taskQuery.data.title}</p><form onSubmit={submit}><button type="submit" disabled={restore.isPending} className="min-h-11 border border-ink bg-ink px-4 text-sm font-semibold text-surface">{restore.isPending ? t('saving') : t('restore')}</button>{problem && <p role="alert" className="mt-4 text-sm text-flagged">{problem}</p>}</form></main>;
}
