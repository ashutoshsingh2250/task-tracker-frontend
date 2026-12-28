'use client';

import { useFormMutation } from '../../lib/use-form-mutation';

import { WorkDialog } from '../work-dialog';

import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFormatter, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  createLeaveRequest, decideLeaveRequest, leaveKeys, leaveTypeName, listLeaveTypes, listMyLeaveRequests,
  listPendingLeaveRequests, useLeaveBalances,
} from '../../features/leave/api';
import { LeaveTypeForm } from '../../features/leave/leave-type-form';
import { LeaveRequestForm } from '../../features/leave/leave-request-form';
import { LeaveManagementPanels } from './leave-management-panels';
import type { LeaveDecisionDto, LeaveRequestResponse } from '../../lib/api/generated/types.gen';
import { ApiError } from '../../lib/api/http';
import { Button } from '../button';
import { Feedback, PageHeader, Pagination, TableFrame } from '../page-surface';
import { useAuthMe } from '../use-auth-me';

type Decision = 'approve' | 'reject' | 'cancel';
type SelectedDecision = { id: string; action: Decision };

function leaveError(error: unknown, t: ReturnType<typeof useTranslations<'Leave'>>) {
  if (!(error instanceof ApiError)) return t('requestError');
  switch (error.problem?.type?.split(':').at(-1)) {
    case 'leave-balance-insufficient': return t('insufficient');
    case 'leave-open-overlap':
    case 'leave-overlap': return t('overlap');
    case 'leave-date-invalid':
    case 'leave-range-invalid': return t('invalidDates');
    case 'leave-type-inactive': return t('inactiveType');
    case 'leave-request-closed': return t('alreadyDecided');
    case 'leave-wrong-stage': return t('wrongStage');
    case 'leave-holiday-conflict': return t('holidayConflict');
    default: return error.status === 403 ? t('permissionDenied') : t('requestError');
  }
}

export function LeaveScreen() {
  const t = useTranslations('Leave');
  const format = useFormatter();
  const client = useQueryClient();
  const profile = useAuthMe();
  const canReview = profile.data?.permissions.includes('leave:approve') === true;
  const canReviewHr = profile.data?.grants?.some((grant) => grant.systemKey === 'HR_ADMIN' || grant.systemKey === 'TENANT_ADMIN') === true;
  const canCreateType = profile.data?.grants?.some((grant) => grant.scope === 'TENANT' && grant.permissions.includes('settings:write')) === true;
  const canAdjustBalances = profile.data?.grants?.some((grant) => grant.scope === 'TENANT' && grant.permissions.includes('leave:approve')) === true;
  const balances = useLeaveBalances();
  const types = useQuery({ queryKey: [...leaveKeys.types, canCreateType], queryFn: () => listLeaveTypes(canCreateType) });
  const requested = useSearchParams().get('view');
  const [chosen, setChosen] = useState<string | null>(null);
  const views = [
    { id: 'personal', label: t('myLeave') },
    ...(canReview ? [{ id: 'reviews', label: t('reviewsTab') }, { id: 'calendar', label: t('calendarTab') }] : []),
    ...(canAdjustBalances || canCreateType ? [{ id: 'administration', label: t('administration') }] : []),
  ];
  const view = chosen ?? (views.some((item) => item.id === requested) ? requested ?? 'personal' : 'personal');
  const mine = useInfiniteQuery({
    queryKey: leaveKeys.mine, initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => listMyLeaveRequests(pageParam), getNextPageParam: (page) => page.nextCursor,
  });
  const pending = useInfiniteQuery({
    queryKey: leaveKeys.pending, initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => listPendingLeaveRequests(pageParam), getNextPageParam: (page) => page.nextCursor, enabled: canReview && view === 'reviews',
  });
  const [notice, setNotice] = useState('');
  const [requestOpen, setRequestOpen] = useState(false);
  const [formVersion, setFormVersion] = useState(0);
  const [selected, setSelected] = useState<SelectedDecision | null>(null);

  function refresh() {
    return Promise.all([
      client.invalidateQueries({ queryKey: leaveKeys.all }),
      client.invalidateQueries({ queryKey: ['reports', 'today'] }),
    ]);
  }

  const create = useFormMutation({
    mutationFn: createLeaveRequest,
    onSuccess: async () => {
      setRequestOpen(false);
      setFormVersion((version) => version + 1);
      setNotice(t('submitted'));
      await refresh();
    },
    onError: async (error) => {
      if (error instanceof ApiError && error.status === 409) await refresh();
    },
  });
  const decide = useFormMutation({
    mutationFn: ({ id, action, input }: SelectedDecision & { input: LeaveDecisionDto }) => decideLeaveRequest(id, action, input),
    onSuccess: async ({ request }, { action }) => {
      setSelected(null);
      const message = action === 'approve' && request.status === 'PENDING' ? 'sentToHr' : action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'cancelled';
      setNotice(t(message));
      await refresh();
    },
    onError: async (error) => {
      if (error instanceof ApiError && error.status === 409) await refresh();
    },
  });

  function select(id: string, action: Decision) {
    decide.reset();
    setSelected({ id, action });
    setNotice('');
  }

  function submitDecision(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || decide.isPending) return;
    const note = String(new FormData(event.currentTarget).get('note') ?? '').trim();
    decide.mutate({ ...selected, input: note ? { note } : {} });
  }

  function decisionForm(request: LeaveRequestResponse, person?: string) {
    if (selected?.id !== request.id) return null;
    return (
      <WorkDialog label={t(`confirm_${selected.action}`)} close={() => setSelected(null)} busy={decide.isPending}>
        <h2>{t(`confirm_${selected.action}`)}</h2>
        {person && <p className="my-2 font-semibold">{person}</p>}
        <RequestSummary request={request} />
        {decide.isError && <Feedback tone="error">{leaveError(decide.error, t)}</Feedback>}
      <form key={selected.action} onSubmit={submitDecision} className="mt-3 space-y-3 border-s-2 border-rule ps-3">
        <label className="block text-secondary font-semibold">
          {t('noteOptional')}
          <textarea name="note" maxLength={500} rows={2} className="form-control mt-2 block w-full py-2 font-normal" />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant={selected.action === 'approve' ? 'primary' : 'danger'} disabled={decide.isPending}>{t(`confirm_${selected.action}`)}</Button>
          <Button onClick={() => setSelected(null)} disabled={decide.isPending}>{t('back')}</Button>
        </div>
      </form>
      </WorkDialog>
    );
  }

  const rows = balances.data?.pages.flatMap((page) => page.items) ?? [];
  const requests = mine.data?.pages.flatMap((page) => page.items) ?? [];
  const reviews = pending.data?.pages.flatMap((page) => page.items) ?? [];
  const activeTypes = types.data?.filter((type) => type.active) ?? [];

  return (
    <div className="operations leave-work">
      <PageHeader title={t('title')} description={t('description')} actions={view === 'personal' && (
        <div className="leave-tools">
          <Button variant="primary" aria-haspopup="dialog" disabled={!activeTypes.length} onClick={() => { create.reset(); setRequestOpen(true); }}>{t('request')}</Button>
          {types.isPending && <Feedback className="mt-3">{t('loading')}</Feedback>}
          {types.isError && <Feedback tone="error" className="mt-3">{leaveError(types.error, t)}</Feedback>}
          {types.isSuccess && !activeTypes.length && <Feedback tone="empty" className="mt-3">{t(canCreateType ? 'setUpTypes' : 'noTypes')}</Feedback>}
          {canCreateType && <LeaveTypeForm />}
          {requestOpen && <WorkDialog label={t('request')} close={() => setRequestOpen(false)} busy={create.isPending}>
            <h2>{t('request')}</h2>
            {create.isError && <Feedback tone="error" className="mt-3">{leaveError(create.error, t)}</Feedback>}
            {activeTypes.length > 0 && <LeaveRequestForm key={formVersion} types={activeTypes} saving={create.isPending} onSubmit={(input) => {
              setNotice('');
              create.mutate(input);
            }} />}
          </WorkDialog>}
        </div>
      )} />
      {notice && <Feedback className="mt-4">{notice}</Feedback>}
      {!selected && decide.isError && <Feedback key={decide.submittedAt} tone="error" className="mt-4">{leaveError(decide.error, t)}</Feedback>}
      {views.length > 1 && (
        <div role="group" aria-label={t('leaveView')} className="work-switch">
          {views.map((item) => (
            <button key={item.id} type="button" aria-pressed={view === item.id} onClick={() => setChosen(item.id)} className={`min-h-11 border px-3 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal ${view === item.id ? 'border-primary bg-primary text-on-primary' : 'border-rule bg-surface text-ink'}`}>{item.label}</button>
          ))}
        </div>
      )}
      {view === 'personal' && <>
      <div className="leave-spread">
        <section aria-labelledby="leave-balances">
          <h2 id="leave-balances" className="section-title">{t('balances')}</h2>
          {(balances.isLoading || balances.isError) && <Feedback tone={balances.isError ? 'error' : 'status'} className="mt-3">{balances.isError ? leaveError(balances.error, t) : t('loading')}</Feedback>}
          {rows.length > 0 && (
            <TableFrame label={t('balances')} className="mt-4">
              <table className="w-full border-collapse text-sm tabular-nums">
                <thead><tr className="text-ink-muted">
                  <th scope="col" className="px-2 py-3 text-start">{t('type')}</th>
                  <th scope="col" className="px-2 py-3 text-end">{t('year')}</th>
                  <th scope="col" className="px-2 py-3 text-end">{t('used')}</th>
                  <th scope="col" className="px-2 py-3 text-end">{t('available')}</th>
                </tr></thead>
                <tbody>{rows.map((balance) => (
                  <tr key={`${balance.leaveTypeId}:${balance.year}`}>
                    <th scope="row" className="px-2 py-3 text-start font-medium">{leaveTypeName(balance.leaveType, t('unknownType'))}</th>
                    <td className="px-2 py-3 text-end">{format.number(balance.year, { useGrouping: false })}</td>
                    <td className="px-2 py-3 text-end">{format.number(balance.usedDays)}</td>
                    <td className="px-2 py-3 text-end">{format.number(balance.availableDays)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </TableFrame>
          )}
          {balances.isSuccess && !rows.length && <Feedback tone="empty" className="mt-3">{t('noBalances')}</Feedback>}
          {balances.hasNextPage && <Pagination hasMore loading={balances.isFetchingNextPage} label={t('moreBalances')} onLoadMore={() => void balances.fetchNextPage()} />}
        </section>
      <section aria-labelledby="leave-history" className="leave-history">
        <h2 id="leave-history" className="section-title">{t('history')}</h2>
        {mine.isLoading && <Feedback className="mt-3">{t('loading')}</Feedback>}
        {mine.isError && <Feedback tone="error" className="mt-3">{leaveError(mine.error, t)}</Feedback>}
        {mine.isSuccess && !requests.length && <Feedback tone="empty" className="mt-3">{t('noRequests')}</Feedback>}
        {requests.length > 0 && <ul className="ruled-list mt-4">{requests.map((request) => (
          <li key={request.id} data-pending={request.status === 'PENDING'} className="py-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <RequestSummary request={request} />
              {request.status === 'PENDING' && <Button disabled={decide.isPending} onClick={() => select(request.id, 'cancel')}>{t('cancelRequest')}</Button>}
            </div>
            {decisionForm(request)}
          </li>
        ))}</ul>}
        {mine.hasNextPage && <Button className="mt-3" disabled={mine.isFetchingNextPage} onClick={() => void mine.fetchNextPage()}>{t('moreRequests')}</Button>}
      </section>
      </div>
      </>}
      {view === 'reviews' && canReview && (
        <section aria-labelledby="leave-review" className="mt-8">
          <h2 id="leave-review" className="section-title">{t('review')}</h2>
          {pending.isLoading && <Feedback className="mt-3">{t('loading')}</Feedback>}
          {pending.isError && <Feedback tone="error" className="mt-3">{leaveError(pending.error, t)}</Feedback>}
          {pending.isSuccess && !reviews.length && <Feedback tone="empty" className="mt-3">{t('noPending')}</Feedback>}
          {reviews.length > 0 && <ul className="ruled-list mt-4">{reviews.map(({ request, requester }) => (
            <li key={request.id} data-pending={request.status === 'PENDING'} className="py-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 break-words">
                  <h3 className="mb-1 font-semibold">{requester.name}</h3>
                  <RequestSummary request={request} />
                </div>
                {(request.stage === 'MANAGER' || canReviewHr) && (
                  <div className="flex flex-wrap gap-2">
                    <Button disabled={decide.isPending} onClick={() => select(request.id, 'approve')}>{t('approve')}</Button>
                    <Button disabled={decide.isPending} onClick={() => select(request.id, 'reject')}>{t('reject')}</Button>
                  </div>
                )}
              </div>
              {decisionForm(request, requester.name)}
            </li>
          ))}</ul>}
          {pending.hasNextPage && <Button className="mt-3" disabled={pending.isFetchingNextPage} onClick={() => void pending.fetchNextPage()}>{t('morePending')}</Button>}
        </section>
      )}
      {(view === 'calendar' || view === 'administration') && <LeaveManagementPanels mode={view} canReview={canReview && view === 'calendar'} canAdjust={canAdjustBalances && view === 'administration'} canManageTypes={canCreateType && view === 'administration'} types={types.data ?? []} />}
    </div>
  );
}

function RequestSummary({ request }: { request: LeaveRequestResponse }) {
  const t = useTranslations('Leave');
  const format = useFormatter();
  const date = (value: string) => format.dateTime(new Date(`${value}T00:00:00Z`), { dateStyle: 'medium', timeZone: 'UTC' });
  const start = date(request.startDate);
  const end = date(request.endDate);
  const startLabel = request.startDayPart === 'FULL' ? start : t('dateWithPart', { date: start, part: t(request.startDayPart) });
  const endLabel = request.endDayPart === 'FULL' ? end : t('dateWithPart', { date: end, part: t(request.endDayPart) });
  const dates = request.startDate === request.endDate ? startLabel : t('dateRange', { start: startLabel, end: endLabel });

  return (
    <div className="min-w-0 space-y-1 break-words text-secondary">
      <p className="font-semibold">{leaveTypeName(request.leaveType, t('unknownType'))}</p>
      <p>{dates}, {t('days', { count: request.days })}</p>
      {request.status === 'PENDING' && request.stage === 'HR' ? (
        <ol aria-label={t('reviewSequence')} className="space-y-1">
          <li>{t('managerApproved')}</li>
          <li className="font-semibold">{t('HR')}</li>
        </ol>
      ) : <p className="font-semibold text-ink-muted">{t(request.status === 'PENDING' ? request.stage : request.status)}</p>}
      {request.reason && <p className="whitespace-pre-wrap text-ink-muted">{t('reasonText', { reason: request.reason })}</p>}
      {request.decisionNote && <p className="whitespace-pre-wrap text-ink-muted">{t('noteText', { note: request.decisionNote })}</p>}
    </div>
  );
}
