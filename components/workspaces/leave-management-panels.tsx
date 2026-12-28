'use client';

import { useFormMutation } from '../../lib/use-form-mutation';

import { ValidatedInput } from '../validated-input';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFormatter, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import {
  adjustLeaveBalance, deactivateLeaveType, leaveKeys, listLeaveBalancesFor, listLeaveDirectory,
  listTeamLeaveCalendar, updateLeaveType,
} from '../../features/leave/api';
import type { LeaveTypeResponse, UpdateLeaveTypeDto } from '../../lib/api/generated/types.gen';
import { ApiError } from '../../lib/api/http';
import { Button } from '../button';
import { Feedback, Pagination, TableFrame } from '../page-surface';

type CalendarLeave = { id: string; startDate: string; endDate: string; startDayPart: 'FULL' | 'FIRST_HALF' | 'SECOND_HALF'; endDayPart: 'FULL' | 'FIRST_HALF' | 'SECOND_HALF' };
const accrualKinds = ['MONTHLY', 'YEARLY', 'ON_JOIN'] as const;
const accrualLabel = { MONTHLY: 'monthly', YEARLY: 'yearly', ON_JOIN: 'onJoin' } as const;

function dateValue(value: string, format: ReturnType<typeof useFormatter>) {
  return format.dateTime(new Date(`${value}T00:00:00Z`), { dateStyle: 'medium', timeZone: 'UTC' });
}

function awayLabel(leave: CalendarLeave, format: ReturnType<typeof useFormatter>, partLabel: (part: CalendarLeave['startDayPart']) => string) {
  const start = dateValue(leave.startDate, format);
  const end = dateValue(leave.endDate, format);
  const startPart = leave.startDayPart === 'FULL' ? '' : partLabel(leave.startDayPart);
  const endPart = leave.endDayPart === 'FULL' ? '' : partLabel(leave.endDayPart);
  if (leave.startDate === leave.endDate) return startPart ? `${start} · ${startPart}` : start;
  return `${startPart ? `${start} (${startPart})` : start} – ${endPart ? `${end} (${endPart})` : end}`;
}

function typeConflict(error: unknown, t: ReturnType<typeof useTranslations<'Leave'>>) {
  const code = error instanceof ApiError ? error.problem?.type?.split(':').at(-1) : undefined;
  if (code === 'leave-type-name-taken') return t('nameTaken');
  if (code === 'leave-type-code-taken') return t('codeTaken');
  if (code === 'leave-type-in-use') return t('typeInUse');
  if (code === 'leave-type-required') return t('lastActiveType');
  return error instanceof ApiError && error.status === 403 ? t('permissionDenied') : t('requestError');
}

export function LeaveManagementPanels({ mode, canReview, canAdjust, canManageTypes, types }: {
  mode: 'calendar' | 'administration';
  canReview: boolean;
  canAdjust: boolean;
  canManageTypes: boolean;
  types: LeaveTypeResponse[];
}) {
  const t = useTranslations('Leave');
  const format = useFormatter();
  const client = useQueryClient();
  const directory = useInfiniteQuery({
    queryKey: ['users', 'directory', 'leave'], initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => listLeaveDirectory(pageParam), getNextPageParam: (page) => page.nextCursor,
    enabled: canReview || canAdjust,
  });
  const people = directory.data?.pages.flatMap((page) => page.items) ?? [];
  const calendar = useQuery({ queryKey: [...leaveKeys.all, 'calendar'], queryFn: listTeamLeaveCalendar, enabled: canReview });
  const [selectedUser, setSelectedUser] = useState('');
  const balances = useInfiniteQuery({
    queryKey: [...leaveKeys.all, 'balances', 'user', selectedUser], initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => listLeaveBalancesFor(selectedUser, pageParam), getNextPageParam: (page) => page.nextCursor,
    enabled: canAdjust && Boolean(selectedUser),
  });
  const balanceRows = balances.data?.pages.flatMap((page) => page.items) ?? [];
  const [adjustNotice, setAdjustNotice] = useState('');
  const [adjustError, setAdjustError] = useState('');
  const [leaveTypeId, setLeaveTypeId] = useState('');
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [days, setDays] = useState('');
  const [note, setNote] = useState('');
  const [preview, setPreview] = useState<{ userId: string; leaveTypeId: string; year: number; days: number; note?: string } | null>(null);
  const activeTypes = types.filter((type) => type.active);
  const selectedTypeId = leaveTypeId || activeTypes[0]?.id || '';
  const adjust = useFormMutation({
    mutationFn: (input: { userId: string; leaveTypeId: string; year: number; days: number; note?: string }) => {
      const { userId, ...body } = input;
      return adjustLeaveBalance(userId, body);
    },
    onSuccess: async () => {
      setAdjustNotice(t('balanceAdjusted')); setAdjustError(''); setPreview(null); setDays(''); setNote('');
      await Promise.all([
        client.invalidateQueries({ queryKey: leaveKeys.all }),
        client.invalidateQueries({ queryKey: ['reports', 'today'] }),
      ]);
    },
    onError: (error) => { setAdjustNotice(''); setAdjustError(error instanceof ApiError && error.status === 403 ? t('permissionDenied') : t('requestError')); },
  });

  function choosePerson(userId: string) {
    setSelectedUser(userId);
    setPreview(null);
    setAdjustNotice('');
    setAdjustError('');
  }

  function reviewAdjustment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = Number(days);
    if (!selectedUser || !selectedTypeId || adjust.isPending || !Number.isInteger(parsed) || parsed === 0) return;
    const trimmed = note.trim();
    setAdjustError(''); setAdjustNotice('');
    setPreview({ userId: selectedUser, leaveTypeId: selectedTypeId, year: Number(year), days: parsed, ...(trimmed ? { note: trimmed } : {}) });
  }

  return <>
    {mode === 'calendar' && canReview && <section aria-labelledby="team-leave-title" className="mt-8 border-t border-rule pt-6">
      <h2 id="team-leave-title" className="section-title">{t('teamCalendar')}</h2>
      <p className="mt-2 text-secondary text-ink-muted">{t('calendarPrivacy')}</p>
      {calendar.isPending && <Feedback className="mt-3">{t('loading')}</Feedback>}
      {calendar.isError && <Feedback tone="error" className="mt-3">{t('requestError')}</Feedback>}
      {calendar.isSuccess && calendar.data.users.length === 0 && <Feedback tone="empty" className="mt-3">{t('calendarEmpty')}</Feedback>}
      {calendar.isSuccess && calendar.data.users.length > 0 && <TableFrame label={t('teamCalendar')} className="mt-3"><table className="w-full min-w-[34rem] text-secondary">
        <thead><tr><th className="px-2 py-3 text-start font-semibold">{t('person')}</th><th className="px-2 py-3 text-start font-semibold">{t('datesAway')}</th></tr></thead>
        <tbody className="divide-y divide-rule">{calendar.data.users.map((user) => {
          const name = people.find((person) => person.id === user.userId)?.name ?? t('teamMember');
          return <tr key={user.userId}><th scope="row" className="px-2 py-3 text-start font-medium">{name}</th><td className="px-2 py-3"><ul className="space-y-1">{(user.leaves as CalendarLeave[]).map((leave) => <li key={leave.id}>{awayLabel(leave, format, (part) => t(part))}</li>)}</ul></td></tr>;
        })}</tbody>
      </table></TableFrame>}
      {directory.hasNextPage && <Pagination hasMore loading={directory.isFetchingNextPage} label={t('morePeople')} onLoadMore={() => void directory.fetchNextPage()} />}
      {directory.isError && <Feedback tone="error" className="mt-3">{t('directoryError')}</Feedback>}
    </section>}

    {mode === 'administration' && canAdjust && <section aria-labelledby="balance-adjust-title" className="mt-8 border-t border-rule pt-6">
      <h2 id="balance-adjust-title" className="section-title">{t('manageBalances')}</h2>
      <p className="mt-2 text-secondary text-ink-muted">{t('adjustmentNote')}</p>
      {directory.isPending && <Feedback className="mt-3">{t('loading')}</Feedback>}
      {directory.isError && <Feedback tone="error" className="mt-3">{t('directoryError')}</Feedback>}
      {directory.isSuccess && <label className="mt-3 grid max-w-xl gap-2 text-secondary font-semibold">{t('person')}
        <select className="form-control font-normal" value={selectedUser} onChange={(event) => choosePerson(event.target.value)}><option value="">{t('choosePerson')}</option>{people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select>
      </label>}
      {directory.hasNextPage && <Pagination hasMore loading={directory.isFetchingNextPage} label={t('morePeople')} onLoadMore={() => void directory.fetchNextPage()} />}
      {selectedUser && <>
        {adjustNotice && <Feedback className="mt-3">{adjustNotice}</Feedback>}
        {adjustError && <Feedback tone="error" className="mt-3">{adjustError}</Feedback>}
        {preview && <div className="mt-4 border-s-2 border-rule bg-surface px-3 py-3">
          <p role="status">{t('adjustmentPreview', { person: people.find((person) => person.id === preview.userId)?.name ?? t('teamMember'), year: format.number(preview.year, { useGrouping: false }), type: types.find((type) => type.id === preview.leaveTypeId)?.name ?? t('unknownType'), change: `${preview.days > 0 ? '+' : ''}${format.number(preview.days)}` })}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" variant="primary" disabled={adjust.isPending} onClick={() => { if (!adjust.isPending) adjust.mutate(preview); }}>{adjust.isPending ? t('loading') : t('confirmAdjustment')}</Button>
            <Button type="button" onClick={() => setPreview(null)} disabled={adjust.isPending}>{t('back')}</Button>
          </div>
        </div>}
        <form onSubmit={reviewAdjustment} className="mt-4 grid max-w-3xl gap-3 border-y border-rule py-4 sm:grid-cols-2">
          <label className="grid gap-1 text-secondary font-semibold">{t('type')}<select required value={selectedTypeId} onChange={(event) => { setLeaveTypeId(event.target.value); setPreview(null); }} className="form-control font-normal">{activeTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}</select></label>
          <label className="grid gap-1 text-secondary font-semibold">{t('year')}<ValidatedInput required type="number" min={2000} max={2100} value={year} onChange={(event) => { setYear(event.target.value); setPreview(null); }} className="form-control font-normal" /></label>
          <label className="grid gap-1 text-secondary font-semibold">{t('adjustDays')}<ValidatedInput required type="number" step={1} min={-1000} max={1000} value={days} onChange={(event) => { setDays(event.target.value); setPreview(null); }} className="form-control font-normal" /></label>
          <label className="grid gap-1 text-secondary font-semibold">{t('adjustReason')}<input maxLength={500} value={note} onChange={(event) => { setNote(event.target.value); setPreview(null); }} className="form-control font-normal" /></label>
          <div className="sm:col-span-2"><Button type="submit" variant="primary" disabled={adjust.isPending || activeTypes.length === 0}>{t('adjustBalance')}</Button></div>
        </form>
        {balances.isPending && <Feedback className="mt-3">{t('loading')}</Feedback>}
        {balances.isError && <Feedback tone="error" className="mt-3">{t('requestError')}</Feedback>}
        {balances.isSuccess && balanceRows.length > 0 && <TableFrame label={t('manageBalances')} className="mt-3"><table className="w-full min-w-[34rem] text-sm tabular-nums">
          <thead><tr><th className="px-2 py-3 text-start font-semibold">{t('type')}</th><th className="px-2 py-3 text-end font-semibold">{t('year')}</th><th className="px-2 py-3 text-end font-semibold">{t('credited')}</th><th className="px-2 py-3 text-end font-semibold">{t('used')}</th><th className="px-2 py-3 text-end font-semibold">{t('available')}</th><th className="px-2 py-3 text-end font-semibold">{t('manual')}</th></tr></thead>
          <tbody className="divide-y divide-rule">{balanceRows.map((balance) => <tr key={`${balance.leaveTypeId}:${balance.year}`}><th scope="row" className="px-2 py-3 text-start font-medium">{typeof balance.leaveType?.name === 'string' ? balance.leaveType.name : t('unknownType')}</th><td className="px-2 py-3 text-end">{balance.year}</td><td className="px-2 py-3 text-end">{format.number(balance.creditedDays + balance.manualDays)}</td><td className="px-2 py-3 text-end">{format.number(balance.usedDays)}</td><td className="px-2 py-3 text-end">{format.number(balance.availableDays)}</td><td className="px-2 py-3 text-end">{format.number(balance.manualDays)}</td></tr>)}</tbody>
        </table></TableFrame>}
        {balances.hasNextPage && <Pagination hasMore loading={balances.isFetchingNextPage} label={t('moreBalances')} onLoadMore={() => void balances.fetchNextPage()} />}
      </>}
    </section>}

    {mode === 'administration' && canManageTypes && <LeaveTypeManager types={types} />}
  </>;
}

function LeaveTypeManager({ types }: { types: LeaveTypeResponse[] }) {
  const t = useTranslations('Leave');
  const format = useFormatter();
  const client = useQueryClient();
  const [editing, setEditing] = useState<LeaveTypeResponse | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const fail = (cause: unknown) => {
    setMessage('');
    setError(typeConflict(cause, t));
  };
  const refresh = () => Promise.all([client.invalidateQueries({ queryKey: leaveKeys.types }), client.invalidateQueries({ queryKey: leaveKeys.all })]);
  const update = useFormMutation({ mutationFn: ({ id, body }: { id: string; body: UpdateLeaveTypeDto }) => updateLeaveType(id, body), onSuccess: async () => { setMessage(t('typeUpdated')); setError(''); setEditing(null); await refresh(); }, onError: fail });
  const deactivate = useFormMutation({ mutationFn: deactivateLeaveType, onSuccess: async () => { setMessage(t('typeDeactivated')); setError(''); setConfirmId(null); await refresh(); }, onError: fail });

  function submit(event: FormEvent<HTMLFormElement>, type: LeaveTypeResponse) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get('name') ?? '').trim();
    const code = String(data.get('code') ?? '').trim();
    if (!name || !code) return;
    setError(''); setMessage('');
    update.mutate({ id: type.id, body: {
      name, code, accrual: data.get('accrual') as UpdateLeaveTypeDto['accrual'], accrualDays: Number(data.get('days')),
      allowHalfDay: data.has('allowHalfDay'), requiresHrApproval: data.has('requiresHrApproval'),
    } });
  }

  return <section aria-labelledby="leave-types-manage" className="mt-8 border-t border-rule pt-6">
    <h2 id="leave-types-manage" className="section-title">{t('manageTypes')}</h2>
    <p className="mt-2 text-secondary text-ink-muted">{t('typeLifecycleNote')}</p>
    {message && <Feedback className="mt-3">{message}</Feedback>}
    {error && <Feedback tone="error" className="mt-3">{error}</Feedback>}
    {types.length === 0 ? <Feedback tone="empty" className="mt-3">{t('noTypes')}</Feedback> : <ul className="ruled-list mt-3">{types.map((type) => <li key={type.id} className="py-3">
      {editing?.id === type.id ? <form onSubmit={(event) => submit(event, type)} className="grid gap-3 sm:grid-cols-2">
        <label className="text-meta font-semibold">{t('typeName')}<ValidatedInput name="name" defaultValue={type.name} required maxLength={100} className="form-control mt-1 block w-full font-normal" /></label>
        <label className="text-meta font-semibold">{t('typeCode')}<ValidatedInput name="code" defaultValue={type.code} required maxLength={20} className="form-control mt-1 block w-full font-normal" /></label>
        <label className="text-meta font-semibold">{t('accrual')}<select name="accrual" defaultValue={type.accrual} className="form-control mt-1 block w-full font-normal">{accrualKinds.map((kind) => <option key={kind} value={kind}>{t(accrualLabel[kind])}</option>)}</select></label>
        <label className="text-meta font-semibold">{t('accrualDays')}<ValidatedInput name="days" type="number" min={0} max={100} step={1} defaultValue={type.accrualDays} required className="form-control mt-1 block w-full font-normal" /></label>
        <label className="flex min-h-11 items-center gap-3 text-secondary"><input type="checkbox" name="allowHalfDay" defaultChecked={type.allowHalfDay} />{t('allowHalfDay')}</label>
        <label className="flex min-h-11 items-center gap-3 text-secondary"><input type="checkbox" name="requiresHrApproval" defaultChecked={type.requiresHrApproval} />{t('requiresHrApproval')}</label>
        <div className="flex flex-wrap gap-2 sm:col-span-2"><Button type="submit" variant="primary" disabled={update.isPending}>{t('saveType')}</Button><Button onClick={() => setEditing(null)}>{t('cancelRequest')}</Button></div>
      </form> : <div className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="font-semibold">{type.name} ({type.code}) {!type.active && <span className="text-meta text-ink-muted">{t('inactiveTypeLabel')}</span>}</p><p className="text-meta text-ink-muted">{t(accrualLabel[type.accrual])} · {formatNumber(type.accrualDays)} {t('accrualDaysShort')}</p></div>
        {type.active && <div className="flex flex-wrap gap-2">{confirmId === type.id ? <><Button variant="danger" disabled={deactivate.isPending} onClick={() => deactivate.mutate(type.id)}>{t('confirmTypeDeactivate')}</Button><Button onClick={() => setConfirmId(null)}>{t('cancelRequest')}</Button></> : <><Button onClick={() => { setMessage(''); setError(''); setConfirmId(null); setEditing(type); }}>{t('editType')}</Button><Button variant="danger" onClick={() => { setMessage(''); setError(''); setConfirmId(type.id); }}>{t('deactivateType')}</Button></>}</div>}
      </div>}
    </li>)}</ul>}
  </section>;

  function formatNumber(value: number) { return format.number(value, { maximumFractionDigits: 2 }); }
}
