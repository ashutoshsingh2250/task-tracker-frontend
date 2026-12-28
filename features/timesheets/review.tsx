'use client';

import { useFormMutation } from '../../lib/use-form-mutation';

import { TaskExpand } from '../../components/task-expand';
import { WorkDialog } from '../../components/work-dialog';

import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '../../components/button';
import { Feedback } from '../../components/page-surface';
import type { PendingEntryResponse } from '../../lib/api/generated/types.gen';
import { ApiError } from '../../lib/api/http';
import { decideWeek, getPending, timesheetKeys } from './api';
import { mondayOf, utcDate } from './calendar';

type Review = { action: 'approve' | 'reject'; userId: string; week: string };

function groupWeeks(items: PendingEntryResponse[]) {
  const groups = new Map<string, { userId: string; name: string; week: string; entries: PendingEntryResponse['entry'][] }>();
  for (const { requester, entry } of items) {
    const week = mondayOf(entry.workDate);
    const key = `${requester.id}:${week}`;
    const group = groups.get(key);
    if (group) group.entries.push(entry);
    else groups.set(key, { userId: requester.id, name: requester.name, week, entries: [entry] });
  }
  return [...groups.values()];
}

export function TimesheetReview() {
  const t = useTranslations('Timesheets');
  const format = useFormatter();
  const client = useQueryClient();
  const [review, setReview] = useState<Review | null>(null);
  const [notice, setNotice] = useState('');
  const query = useInfiniteQuery({
    queryKey: timesheetKeys.pending, initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => getPending(pageParam), getNextPageParam: (page) => page.nextCursor,
  });
  const decision = useFormMutation({
    mutationFn: (review: Review) => decideWeek(review.userId, review.week, review.action),
    onSuccess: async ({ status }) => {
      setReview(null);
      setNotice(t(status === 'APPROVED' ? 'approved' : 'rejected'));
      await client.invalidateQueries({ queryKey: timesheetKeys.all });
    },
    onError: async (error) => {
      if (error instanceof ApiError && error.status === 409) await query.refetch();
    },
  });
  const groups = groupWeeks(query.data?.pages.flatMap((page) => page.items) ?? []);

  function select(group: { userId: string; week: string }, action: Review['action']) {
    decision.reset();
    setNotice('');
    setReview({ userId: group.userId, week: group.week, action });
  }

  return (
    <section aria-labelledby="timesheet-review" className="mt-8 border-t border-rule pt-6">
      <h2 id="timesheet-review" className="section-title">{t('review')}</h2>
      {notice && <Feedback className="mt-3">{notice}</Feedback>}
      {(query.isError || decision.isError) && <Feedback className="mt-3" tone="error">{t('reviewError')}</Feedback>}
      {query.isLoading && <Feedback className="mt-3">{t('loading')}</Feedback>}
      {query.isSuccess && !groups.length && <Feedback className="mt-3" tone="empty">{t('noPending')}</Feedback>}
      {groups.length > 0 && <ul className="ruled-list mt-4">{groups.map((group) => (
        <li key={`${group.userId}:${group.week}`} className="py-4">
          <h3 className="break-words font-semibold">{group.name}</h3>
          <p className="text-secondary text-ink-muted">{t('weekOf', { date: format.dateTime(utcDate(group.week), { dateStyle: 'medium', timeZone: 'UTC' }) })}</p>
          <ul className="mt-2 space-y-2">
            {group.entries.map((entry) => <li key={entry.id} className="break-words text-secondary">
              {format.dateTime(utcDate(entry.workDate), { dateStyle: 'medium', timeZone: 'UTC' })}, {entry.task?.title ?? t('noTask')}, {t('minuteCount', { count: entry.minutes })}
              {entry.task && <TaskExpand task={entry.task} />}
              {entry.note && <p className="whitespace-pre-wrap text-ink-muted">{entry.note}</p>}
            </li>)}
          </ul>
          {/* Pending entries are paginated across weeks, so wait for all pages before deciding a whole week. */}
          {review?.userId === group.userId && review.week === group.week
            ? <WorkDialog label={group.name} busy={decision.isPending} close={() => setReview(null)}>
              <h2>{group.name}</h2>
              <p className="mt-3">{t('weekOf', { date: format.dateTime(utcDate(group.week), { dateStyle: 'medium', timeZone: 'UTC' }) })}</p>
              <p>{t('total', { count: group.entries.reduce((sum, entry) => sum + entry.minutes, 0) })}</p>
              {decision.isError && <Feedback tone="error">{t('reviewError')}</Feedback>}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button variant={review.action === 'approve' ? 'primary' : 'danger'} disabled={decision.isPending || query.hasNextPage} onClick={() => decision.mutate(review)}>{t(review.action === 'approve' ? 'confirmApprove' : 'confirmReject')}</Button>
                <Button disabled={decision.isPending} onClick={() => setReview(null)}>{t('cancel')}</Button>
              </div>
            </WorkDialog>
            : <div className="mt-3 flex flex-wrap gap-2">
                <Button disabled={decision.isPending || query.hasNextPage} onClick={() => select(group, 'approve')}>{t('approve')}</Button>
                <Button disabled={decision.isPending || query.hasNextPage} onClick={() => select(group, 'reject')}>{t('reject')}</Button>
              </div>}
        </li>
      ))}</ul>}
      {query.hasNextPage && <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>{t('morePending')}</Button>
        <p className="text-secondary text-ink-muted">{t('loadBeforeReview')}</p>
      </div>}
    </section>
  );
}
