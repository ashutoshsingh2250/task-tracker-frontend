'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFormatter, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import {
  adjustLeaveBalance, deactivateLeaveType, leaveKeys, listLeaveBalancesFor, listLeaveDirectory,
  listTeamLeaveCalendar, updateLeaveType,
} from '../../features/leave/api';
import type { LeaveTypeResponse, UpdateLeaveTypeDto } from '../../lib/api/generated/types.gen';
import { ApiError } from '../../lib/api/http';
import { Button } from '../button';
import { Feedback, TableFrame } from '../page-surface';

type CalendarLeave = { id: string; startDate: string; endDate: string; startDayPart: 'FULL' | 'FIRST_HALF' | 'SECOND_HALF'; endDayPart: 'FULL' | 'FIRST_HALF' | 'SECOND_HALF' };
const accrualKinds = ['MONTHLY', 'YEARLY', 'ON_JOIN'] as const;

function dateValue(value: string, format: ReturnType<typeof useFormatter>) {
  return format.dateTime(new Date(`${value}T00:00:00Z`), { dateStyle: 'medium', timeZone: 'UTC' });
}

export function LeaveManagementPanels({ canReview, canAdjust, canManageTypes, types }: {
  canReview: boolean;
  canAdjust: boolean;
  canManageTypes: boolean;
  types: LeaveTypeResponse[];
}) {
  const t = useTranslations('Leave');
  const format = useFormatter();
  const client = useQueryClient();
  const directory = useQuery({ queryKey: ['users', 'directory', 'leave'], queryFn: listLeaveDirectory, enabled: canReview || canAdjust });
  const calendar = useQuery({ queryKey: [...leaveKeys.all, 'calendar'], queryFn: listTeamLeaveCalendar, enabled: canReview });
  const [selectedUser, setSelectedUser] = useState('');
  const balances = useQuery({ queryKey: [...leaveKeys.all, 'balances', 'user', selectedUser], queryFn: () => listLeaveBalancesFor(selectedUser), enabled: canAdjust && Boolean(selectedUser) });
  const [adjustNotice, setAdjustNotice] = useState('');
  const [adjustError, setAdjustError] = useState('');
  const adjust = useMutation({
    mutationFn: (input: { userId: string; leaveTypeId: string; year: number; days: number; note?: string }) => {
      const { userId, ...body } = input;
      return adjustLeaveBalance(userId, body);
    },
    onSuccess: async () => {
      setAdjustNotice(t('balanceAdjusted')); setAdjustError('');
      await Promise.all([client.invalidateQueries({ queryKey: [...leaveKeys.all, 'balances', 'user', selectedUser] }), client.invalidateQueries({ queryKey: leaveKeys.all })]);
    },
    onError: (error) => { setAdjustNotice(''); setAdjustError(error instanceof ApiError && error.status === 403 ? t('permissionDenied') : t('requestError')); },
  });

  function submitAdjustment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedUser || adjust.isPending) return;
    const data = new FormData(event.currentTarget);
    const days = Number(data.get('days'));
    if (!Number.isInteger(days) || days === 0) return;
    const note = String(data.get('note') ?? '').trim();
    setAdjustError(''); setAdjustNotice('');
    adjust.mutate({ userId: selectedUser, leaveTypeId: String(data.get('leaveTypeId')), year: Number(data.get('year')), days, ...(note ? { note } : {}) });
  }

  return <>
    {canReview && <section aria-labelledby="team-leave-title" className="mt-8 border-t border-rule pt-6">
      <h2 id="team-leave-title" className="section-title">{t('teamCalendar')}</h2>
      <p className="mt-2 text-secondary text-ink-muted">{t('calendarPrivacy')}</p>
      {calendar.isPending && <Feedback className="mt-3">{t('loading')}</Feedback>}
      {calendar.isError && <Feedback tone="error" className="mt-3">{t('requestError')}</Feedback>}
      {calendar.isSuccess && calendar.data.users.length === 0 && <Feedback tone="empty" className="mt-3">{t('calendarEmpty')}</Feedback>}
      {calendar.isSuccess && calendar.data.users.length > 0 && <TableFrame label={t('teamCalendar')} className="mt-3"><table className="w-full min-w-[34rem] text-secondary">
        <thead><tr><th className="px-2 py-3 text-start font-semibold">{t('person')}</th><th className="px-2 py-3 text-start font-semibold">{t('datesAway')}</th></tr></thead>
        <tbody className="divide-y divide-rule">{calendar.data.users.map((user) => {
          const name = directory.data?.items.find((person) => person.id === user.userId)?.name ?? t('teamMember');
          return <tr key={user.userId}><th scope="row" className="px-2 py-3 text-start font-medium">{name}</th><td className="px-2 py-3"><ul className="space-y-1">{(user.leaves as CalendarLeave[]).map((leave) => {
            const start = dateValue(leave.startDate, format);
            const end = dateValue(leave.endDate, format);
            const part = leave.startDayPart === 'FULL' && leave.endDayPart === 'FULL' ? '' : ` · ${t('halfDay')}`;
            return <li key={leave.id}>{start === end ? start : `${start} – ${end}`}{part}</li>;
          })}</ul></td></tr>;
        })}</tbody>
      </table></TableFrame>}
      {directory.isError && <Feedback tone="error" className="mt-3">{t('directoryError')}</Feedback>}
    </section>}

    {canAdjust && <section aria-labelledby="balance-adjust-title" className="mt-8 border-t border-rule pt-6">
      <h2 id="balance-adjust-title" className="section-title">{t('manageBalances')}</h2>
      <p className="mt-2 text-secondary text-ink-muted">{t('adjustmentNote')}</p>
      {directory.isPending && <Feedback className="mt-3">{t('loading')}</Feedback>}
      {directory.isError && <Feedback tone="error" className="mt-3">{t('directoryError')}</Feedback>}
      {directory.isSuccess && <label className="mt-3 grid max-w-xl gap-2 text-secondary font-semibold">{t('person')}
        <select className="form-control font-normal" value={selectedUser} onChange={(event) => setSelectedUser(event.target.value)}><option value="">{t('choosePerson')}</option>{directory.data.items.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select>
      </label>}
      {selectedUser && <>
        {adjustNotice && <Feedback className="mt-3">{adjustNotice}</Feedback>}
        {adjustError && <Feedback tone="error" className="mt-3">{adjustError}</Feedback>}
        <form onSubmit={submitAdjustment} className="mt-4 grid max-w-3xl gap-3 border-y border-rule py-4 sm:grid-cols-2">
          <label className="grid gap-1 text-secondary font-semibold">{t('type')}<select required name="leaveTypeId" className="form-control font-normal">{types.filter((type) => type.active).map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}</select></label>
          <label className="grid gap-1 text-secondary font-semibold">{t('year')}<input required name="year" type="number" min={2000} max={2100} defaultValue={new Date().getFullYear()} className="form-control font-normal" /></label>
          <label className="grid gap-1 text-secondary font-semibold">{t('adjustDays')}<input required name="days" type="number" step={1} min={-1000} max={1000} className="form-control font-normal" /></label>
          <label className="grid gap-1 text-secondary font-semibold">{t('adjustReason')}<input name="note" maxLength={500} className="form-control font-normal" /></label>
          <div className="sm:col-span-2"><Button type="submit" variant="primary" disabled={adjust.isPending || types.every((type) => !type.active)}>{adjust.isPending ? t('loading') : t('adjustBalance')}</Button></div>
        </form>
        {balances.isPending && <Feedback className="mt-3">{t('loading')}</Feedback>}
        {balances.isError && <Feedback tone="error" className="mt-3">{t('requestError')}</Feedback>}
        {balances.isSuccess && balances.data.items.length > 0 && <TableFrame label={t('manageBalances')} className="mt-3"><table className="w-full min-w-[34rem] text-secondary">
          <thead><tr><th className="px-2 py-3 text-start font-semibold">{t('type')}</th><th className="px-2 py-3 text-end font-semibold">{t('year')}</th><th className="px-2 py-3 text-end font-semibold">{t('credited')}</th><th className="px-2 py-3 text-end font-semibold">{t('used')}</th><th className="px-2 py-3 text-end font-semibold">{t('available')}</th><th className="px-2 py-3 text-end font-semibold">{t('manual')}</th></tr></thead>
          <tbody className="divide-y divide-rule">{balances.data.items.map((balance) => <tr key={`${balance.leaveTypeId}:${balance.year}`}><th scope="row" className="px-2 py-3 text-start font-medium">{typeof balance.leaveType?.name === 'string' ? balance.leaveType.name : t('unknownType')}</th><td className="px-2 py-3 text-end">{balance.year}</td><td className="px-2 py-3 text-end">{format.number(balance.creditedDays + balance.manualDays)}</td><td className="px-2 py-3 text-end">{format.number(balance.usedDays)}</td><td className="px-2 py-3 text-end">{format.number(balance.availableDays)}</td><td className="px-2 py-3 text-end">{format.number(balance.manualDays)}</td></tr>)}</tbody>
        </table></TableFrame>}
      </>}
    </section>}

    {canManageTypes && <LeaveTypeManager types={types} />}
  </>;
}

function LeaveTypeManager({ types }: { types: LeaveTypeResponse[] }) {
  const t = useTranslations('Leave');
  const client = useQueryClient();
  const [editing, setEditing] = useState<LeaveTypeResponse | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const fail = (cause: unknown) => {
    setMessage('');
    setError(cause instanceof ApiError && cause.status === 409 ? t('typeInUse') : cause instanceof ApiError && cause.status === 403 ? t('permissionDenied') : t('requestError'));
  };
  const refresh = () => Promise.all([client.invalidateQueries({ queryKey: leaveKeys.types }), client.invalidateQueries({ queryKey: leaveKeys.all })]);
  const update = useMutation({ mutationFn: ({ id, body }: { id: string; body: UpdateLeaveTypeDto }) => updateLeaveType(id, body), onSuccess: async () => { setMessage(t('typeUpdated')); setError(''); setEditing(null); await refresh(); }, onError: fail });
  const deactivate = useMutation({ mutationFn: deactivateLeaveType, onSuccess: async () => { setMessage(t('typeDeactivated')); setError(''); setConfirmId(null); await refresh(); }, onError: fail });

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
        <label className="text-meta font-semibold">{t('typeName')}<input name="name" defaultValue={type.name} required maxLength={100} className="form-control mt-1 block w-full font-normal" /></label>
        <label className="text-meta font-semibold">{t('typeCode')}<input name="code" defaultValue={type.code} required maxLength={20} className="form-control mt-1 block w-full font-normal" /></label>
        <label className="text-meta font-semibold">{t('accrual')}<select name="accrual" defaultValue={type.accrual} className="form-control mt-1 block w-full font-normal">{accrualKinds.map((kind) => <option key={kind} value={kind}>{t(kind)}</option>)}</select></label>
        <label className="text-meta font-semibold">{t('accrualDays')}<input name="days" type="number" min={0} max={100} step={1} defaultValue={type.accrualDays} required className="form-control mt-1 block w-full font-normal" /></label>
        <label className="flex min-h-11 items-center gap-3 text-secondary"><input type="checkbox" name="allowHalfDay" defaultChecked={type.allowHalfDay} />{t('allowHalfDay')}</label>
        <label className="flex min-h-11 items-center gap-3 text-secondary"><input type="checkbox" name="requiresHrApproval" defaultChecked={type.requiresHrApproval} />{t('requiresHrApproval')}</label>
        <div className="flex flex-wrap gap-2 sm:col-span-2"><Button type="submit" variant="primary" disabled={update.isPending}>{t('saveType')}</Button><Button onClick={() => setEditing(null)}>{t('cancelRequest')}</Button></div>
      </form> : <div className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="font-semibold">{type.name} ({type.code}) {!type.active && <span className="text-meta text-ink-muted">{t('inactiveTypeLabel')}</span>}</p><p className="text-meta text-ink-muted">{t(type.accrual === 'MONTHLY' ? 'monthly' : type.accrual === 'YEARLY' ? 'yearly' : 'onJoin')} · {formatNumber(type.accrualDays)} {t('accrualDaysShort')}</p></div>
        {type.active && <div className="flex flex-wrap gap-2">{confirmId === type.id ? <><Button variant="danger" disabled={deactivate.isPending} onClick={() => deactivate.mutate(type.id)}>{t('confirmTypeDeactivate')}</Button><Button onClick={() => setConfirmId(null)}>{t('cancelRequest')}</Button></> : <><Button onClick={() => { setMessage(''); setError(''); setConfirmId(null); setEditing(type); }}>{t('editType')}</Button><Button variant="danger" onClick={() => { setMessage(''); setError(''); setConfirmId(type.id); }}>{t('deactivateType')}</Button></>}</div>}
      </div>}
    </li>)}</ul>}
  </section>;

  function formatNumber(value: number) { return new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value); }
}
