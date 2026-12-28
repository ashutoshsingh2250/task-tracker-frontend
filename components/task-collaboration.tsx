'use client';

import { useMemo, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFormatter, useTranslations } from 'next-intl';
import { Button } from './button';
import { ApiError, apiRequest } from '../lib/api/http';
import { addTaskWatcher, createTaskAttachment, createTaskComment, fetchTaskActivity, fetchTaskAttachments, fetchTaskComments, fetchTaskWatchers, removeTaskWatcher, taskKeys, type TaskActivityPageResponse, type TaskAttachment, type TaskComment, type TaskWatcherPageResponse } from '../features/tasks/api/tasks';

export function TaskCollaboration({ taskId, watching }: { taskId: string; watching: boolean }) {
  const t = useTranslations('Tasks');
  const format = useFormatter();
  const queryClient = useQueryClient();
  const commentsQuery = useQuery({ queryKey: taskKeys.comments(taskId), queryFn: () => fetchTaskComments(taskId) });
  const attachmentsQuery = useQuery({ queryKey: [...taskKeys.all, 'attachments', taskId], queryFn: () => fetchTaskAttachments(taskId) });
  const activityQuery = useQuery({ queryKey: taskKeys.activity(taskId), queryFn: () => fetchTaskActivity(taskId) });
  const watchersQuery = useQuery({ queryKey: taskKeys.watchers(taskId), queryFn: () => fetchTaskWatchers(taskId) });
  const [watchingState, setWatchingState] = useState(watching);
  const posting = useRef(false);
  const [body, setBody] = useState('');
  const [mentionQuery, setMentionQuery] = useState('');
  const [problem, setProblem] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [uploading, setUploading] = useState(false);
  const commentMutation = useMutation({ mutationFn: () => createTaskComment(taskId, { body }), onSuccess: async () => { setBody(''); setMentionQuery(''); setProblem(''); await queryClient.invalidateQueries({ queryKey: taskKeys.comments(taskId) }); await queryClient.invalidateQueries({ queryKey: taskKeys.activity(taskId) }); } });
  const watchMutation = useMutation({ mutationFn: async () => watchingState ? removeTaskWatcher(taskId, selfId ?? '') : addTaskWatcher(taskId, selfId ?? ''), onSuccess: async () => { setWatchingState((current) => !current); await queryClient.invalidateQueries({ queryKey: taskKeys.watchers(taskId) }); await queryClient.invalidateQueries({ queryKey: taskKeys.detail(taskId) }); } });
  const selfIdQuery = useQuery({ queryKey: ['auth', 'me'], queryFn: () => apiRequest<{ userId: string }>('/api/v1/auth/me'), staleTime: 30_000 });
  const selfId = selfIdQuery.data?.userId;
  const directoryQuery = useQuery({ queryKey: ['users', 'task-mention', mentionQuery], queryFn: () => apiRequest<{ items: Array<{ id: string; name: string }> }>(`/api/v1/users/directory?q=${encodeURIComponent(mentionQuery.trim())}&limit=10`), enabled: mentionQuery.trim().length > 0 });
  const mentionCandidates = useMemo(() => directoryQuery.data?.items ?? [], [directoryQuery.data]);
  const comments = commentsQuery.data as { items: TaskComment[]; nextCursor: string | null } | undefined;
  const attachments = attachmentsQuery.data as TaskAttachment[] | undefined;
  const activity = activityQuery.data as TaskActivityPageResponse | undefined;
  const watchers = watchersQuery.data as TaskWatcherPageResponse | undefined;

  function submitComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (posting.current || !body.trim()) return;
    posting.current = true;
    setProblem('');
    commentMutation.mutate(undefined, { onSettled: () => { posting.current = false; }, onError: (error) => setProblem(error instanceof ApiError ? error.message : t('requestError')) });
  }

  function insertMention(userId: string) {
    const at = body.lastIndexOf('@');
    setBody(`${at >= 0 ? body.slice(0, at) : body}@[${userId}] `);
    setMentionQuery('');
  }

  async function uploadFile(file: File) {
    if (file.size > 25 * 1024 * 1024) { setUploadError(t('attachmentTooLarge')); return; }
    setUploading(true);
    setUploadError('');
    try {
      const registered = await createTaskAttachment(taskId, { fileName: file.name, contentType: file.type || 'application/octet-stream', sizeBytes: file.size });
      if (!registered.uploadUrl) throw new Error('upload-unavailable');
      const response = await fetch(registered.uploadUrl, { method: 'PUT', headers: { 'Content-Type': registered.contentType }, body: file });
      if (!response.ok) throw new Error('upload-failed');
      await queryClient.invalidateQueries({ queryKey: [...taskKeys.all, 'attachments', taskId] });
    } catch (error) { setUploadError(error instanceof ApiError ? error.message : t('attachmentFailed')); }
    finally { setUploading(false); }
  }

  const when = (value: string) => format.dateTime(new Date(value), { dateStyle: 'medium', timeStyle: 'short' });
  return <div className="min-w-0" data-modified={Boolean(body.trim())} aria-busy={uploading}>
    <section className="border-b border-rule py-6"><h2 className="section-title">{t('comments')}</h2><form onSubmit={submitComment} className="mt-4"><label className="block text-sm font-semibold">{t('writeComment')}<textarea readOnly={commentMutation.isPending} aria-describedby={problem ? 'comment-error' : undefined} required maxLength={5000} value={body} onChange={(event) => { const value = event.target.value; setBody(value); const at = value.lastIndexOf('@'); setMentionQuery(at >= 0 ? value.slice(at + 1).split(/\s/)[0] ?? '' : ''); }} rows={3} className="form-control mt-2 w-full py-3 text-sm" /></label>{mentionQuery && <ul aria-label={t('mentionSuggestions')} className="mt-2 border border-rule bg-surface">{directoryQuery.isPending ? <li className="px-3 py-2 text-sm text-ink-muted">{t('loading')}</li> : mentionCandidates.length ? mentionCandidates.map((person) => <li key={person.id}><button type="button" onClick={() => insertMention(person.id)} className="min-h-11 w-full px-3 text-start text-sm hover:bg-paper">{person.name}</button></li>) : <li className="px-3 py-2 text-sm text-ink-muted">{t('noMentionMatches')}</li>}</ul>}<Button type="submit" variant="primary" disabled={commentMutation.isPending || !body.trim()} className="mt-3">{commentMutation.isPending ? t('saving') : t('addComment')}</Button></form>{problem && <p id="comment-error" role="alert" className="mt-3 text-sm text-flagged">{problem}</p>}{comments && comments.items.length === 0 && <p className="mt-4 text-sm text-ink-muted">{t('noComments')}</p>}<ul className="mt-4 divide-y divide-rule">{comments?.items.map((comment) => <li key={comment.id} className="py-4"><p className="whitespace-pre-wrap break-words text-sm leading-6">{comment.deletedAt ? t('commentRemoved') : comment.body}</p><time className="mt-2 block text-xs text-ink-muted" dateTime={comment.createdAt}>{when(comment.createdAt)}</time></li>)}</ul>{commentsQuery.isError && <p role="alert" className="py-3 text-sm text-flagged">{t('collaborationUnavailable')}</p>}</section>
    <section className="border-b border-rule py-6"><h2 className="section-title">{t('attachments')}</h2><label className="mt-3 inline-flex min-h-11 cursor-pointer focus-within:outline-2 focus-within:outline-ink items-center border border-rule px-3 text-sm font-semibold">{uploading ? t('uploading') : t('addAttachment')}<input type="file" aria-describedby={uploadError ? 'attachment-error' : undefined} className="sr-only" disabled={uploading} onChange={(event) => { const file = event.currentTarget.files?.[0]; if (file) void uploadFile(file); event.currentTarget.value = ''; }} /></label>{uploadError && <p id="attachment-error" role="alert" className="field-error">{uploadError}</p>}{attachments && attachments.length === 0 && <p className="mt-3 text-sm text-ink-muted">{t('noAttachments')}</p>}<ul className="mt-3 divide-y divide-rule">{attachments?.map((attachment) => <li key={attachment.id} className="break-words py-3 text-sm">{attachment.fileName}<span className="ms-2 text-xs text-ink-muted">{t('fileSizeKb', { value: Math.ceil(attachment.sizeBytes / 1024) })}</span></li>)}</ul></section>
    <section className="border-b border-rule py-6"><h2 className="section-title">{t('watchers')}</h2><button type="button" onClick={() => watchMutation.mutate()} disabled={!selfId || watchMutation.isPending} className="mt-3 min-h-11 border border-rule px-3 text-sm font-semibold">{watchingState ? t('stopWatching') : t('watchTask')}</button>{watchers && watchers.items.length === 0 && <p className="mt-3 text-sm text-ink-muted">{t('noWatchers')}</p>}<ul className="mt-3">{watchers?.items.map((watcher) => <li key={watcher.userId} className="border-t border-rule py-2 text-sm">{watcher.name}</li>)}</ul></section>
    <section className="py-6"><h2 className="section-title">{t('taskHistory')}</h2>{activity && activity.items.length === 0 && <p className="mt-3 text-sm text-ink-muted">{t('noActivity')}</p>}<ul className="mt-3">{activity?.items.map((item) => <li key={item.id} className="border-t border-rule py-3 text-sm"><span>{t(`activity_${item.type}`)}</span><time className="mt-1 block text-xs text-ink-muted" dateTime={item.createdAt}>{when(item.createdAt)}</time></li>)}</ul>{activityQuery.isError && <p role="alert" className="mt-2 text-sm text-flagged">{t('collaborationUnavailable')}</p>}</section>
  </div>;
}
