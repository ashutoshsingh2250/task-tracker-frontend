'use client';

import { ValidatedInput } from '../validated-input';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFormatter, useTranslations } from 'next-intl';
import { useMemo, useRef, useState, type FormEvent } from 'react';
import { editShift, createShift, createShiftAssignments, deactivateShift, listShifts, shiftKeys } from '../../features/attendance/team-api';
import { listUsers, userKeys } from '../../features/users/api/users';
import type { CreateShiftDto, ShiftResponse } from '../../lib/api/generated/types.gen';
import { ApiError } from '../../lib/api/http';
import { Button } from '../button';
import { AdminLocalNav } from '../admin-local-nav';
import { Feedback, PageHeader } from '../page-surface';


const days = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] as const;
function clockMinutes(value: string) {
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}
function clockText(value: number) {
  return [Math.floor(value / 60) % 24, value % 60].map((n) => String(n).padStart(2, '0')).join(':');
}

function todayInput() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function ShiftsAdminScreen() {
  const t = useTranslations('Shifts');
  const format = useFormatter();
  const [editing, setEditing] = useState<ShiftResponse>();
  const [flex, setFlex] = useState(false);
  const [bounded, setBounded] = useState(false);
  const [paid, setPaid] = useState(false);
  const [problem, setProblem] = useState<{ field: string; message: string }>();
  function selectEdit(shift?: ShiftResponse) {
    setProblem(undefined);
    setEditing(shift);
    setFlex(shift?.flexWindowMinutes != null);
    setBounded(Boolean(shift?.flexWindowMinutes));
    setPaid(false);
    document.getElementById('shift-create-title')?.scrollIntoView();
  }
  const client = useQueryClient();
  const shifts = useQuery({ queryKey: shiftKeys.list, queryFn: listShifts });
  const people = useQuery({ queryKey: userKeys.list({ status: 'ACTIVE' }), queryFn: () => listUsers({ status: 'ACTIVE' }) });
  const invited = useQuery({ queryKey: userKeys.list({ status: 'INVITED' }), queryFn: () => listUsers({ status: 'INVITED' }) });
  const [selectedShift, setSelectedShift] = useState('');
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [effectiveFrom, setEffectiveFrom] = useState(todayInput);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const mutationError = (cause: unknown) => {
    setError(cause instanceof ApiError && cause.status === 409 ? t('conflict') : cause instanceof ApiError && cause.status === 403 ? t('permissionDenied') : t('requestError'));
    setNotice('');
  };

  const refresh = async () => Promise.all([
    client.invalidateQueries({ queryKey: shiftKeys.all }),
    client.invalidateQueries({ queryKey: userKeys.all }),
    client.invalidateQueries({ queryKey: ['admin', 'settings'] }),
  ]);
  const savingShift = useRef(false);
  const create = useMutation({ onSettled: () => { savingShift.current = false; }, mutationFn: (body: CreateShiftDto) => editing ? editShift(editing.id, body) : createShift(body), onSuccess: async () => { setNotice(t(editing ? 'updated' : 'created')); if (editing) selectEdit(); setError(''); await refresh(); }, onError: mutationError });
  const assign = useMutation({ mutationFn: createShiftAssignments, onSuccess: async (result) => { setNotice(t('assigned', { count: result.createdCount })); setError(''); setSelectedUsers([]); await refresh(); }, onError: mutationError });
  const remove = useMutation({ mutationFn: deactivateShift, onSuccess: async () => { setNotice(t('deactivated')); setError(''); await refresh(); }, onError: mutationError });

  const activePeople = useMemo(() => [...(people.data?.items ?? []), ...(invited.data?.items ?? [])]
    .filter((person, index, all) => all.findIndex((candidate) => candidate.id === person.id) === index), [invited.data, people.data]);

  function submitShift(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingShift.current) return;
    const form = event.currentTarget;
    function reject(field: string, message: string) {
      setProblem({ field, message });
      const input = form.elements.namedItem(field);
      if (input instanceof HTMLInputElement) {
        input.focus({ preventScroll: true });
        requestAnimationFrame(() => input.scrollIntoView({ block: 'center' }));
      }
    }
    const data = new FormData(form);
    const workingDays = days.filter((day) => data.get(`day-${day}`) === 'on');
    if (!workingDays.length) { setError(t('chooseDay')); return; }
    const start = flex && !bounded ? 0 : clockMinutes(String(data.get('startTime')));
    const windowMinutes = bounded ? clockMinutes(String(data.get('latest'))) - start : 0;
    const unpaid = flex && paid ? 0 : Number(data.get('breakMinutes'));
    const span = Number(data.get('hours')) * 60 + Number(data.get('minutes')) + unpaid;
    if (flex && (span <= unpaid || span > 960)) return reject('hours', t('invalidFlex'));
    if (flex && bounded && windowMinutes <= 0) return reject('latest', t('laterStart'));
    if (!flex) {
      const end = clockMinutes(String(data.get('endTime')));
      const duration = end > start ? end - start : 1440 + end - start;
      if (unpaid >= duration) return reject('breakMinutes', t('shorterBreak'));
    }
    const body: CreateShiftDto = {
      name: String(data.get('name')).trim(), startTime: clockText(start), endTime: flex ? clockText(start + span) : String(data.get('endTime')),
      flexWindowMinutes: flex ? windowMinutes : null, halfDayPercent: Number(data.get('halfDayPercent')),
      breakMinutes: unpaid, graceMinutes: Number(data.get('graceMinutes')), workingDays,
      overtimeThresholdMinutes: Number(data.get('overtimeThresholdMinutes')),
    };
    savingShift.current = true;
    setError(''); setNotice(''); create.mutate(body);
  }

  const options = new Map<string, string>();
  for (const person of activePeople) options.set(person.id, `${person.name}${person.employeeCode ? ` (${person.employeeCode})` : ''}`);

  return <>
    <PageHeader title={t('title')} navigation={<AdminLocalNav current="shifts" />} />
    {error && <Feedback tone="error" className="mt-4">{error}</Feedback>}
    {notice && <Feedback className="mt-4">{notice}</Feedback>}
    <section className="mt-6" aria-labelledby="shift-create-title">
      <h2 id="shift-create-title" className="mb-4 section-title">{t(editing ? 'edit' : 'create')}</h2>
      <form key={editing?.id ?? 'new'} className="field-grid shift-fields" onSubmit={submitShift} onChange={() => setProblem(undefined)}>
        <label className="grid gap-1 text-secondary font-semibold col-span-full">{t('name')}<ValidatedInput required name="name" defaultValue={editing?.name} maxLength={100} className="form-control" /></label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={flex} onChange={(e) => setFlex(e.target.checked)} />{t('flex')}</label>
        {flex && <>
          <label className="grid gap-1">{t('hours')}<ValidatedInput className="form-control" name="hours" relatedError={problem?.field === 'hours' ? problem.message : undefined} type="number" min={0} max={16} required defaultValue={editing ? Math.floor((editing.durationMinutes - editing.breakMinutes) / 60) : 8} /></label>
          <label className="grid gap-1">{t('minutes')}<ValidatedInput className="form-control" name="minutes" type="number" min={0} max={59} required defaultValue={editing ? (editing.durationMinutes - editing.breakMinutes) % 60 : 0} /></label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={bounded} onChange={(e) => setBounded(e.target.checked)} />{t('window')}</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} />{t('paid')}</label>
        </>}
        {(!flex || bounded) && <label className="grid gap-1">{t(flex ? 'earliest' : 'start')}<ValidatedInput required name="startTime" type="time" defaultValue={editing?.startTime} className="form-control" /></label>}
        {!flex && <label className="grid gap-1">{t('end')}<ValidatedInput required name="endTime" type="time" defaultValue={editing?.endTime} className="form-control" /></label>}
        {flex && bounded && <label className="grid gap-1">{t('latest')}<ValidatedInput required name="latest" relatedError={problem?.field === 'latest' ? problem.message : undefined} type="time" className="form-control" defaultValue={editing?.flexWindowMinutes ? clockText(clockMinutes(editing.startTime) + editing.flexWindowMinutes) : undefined} /></label>}
        <label className="grid gap-1">{t('halfDay')}<ValidatedInput name="halfDayPercent" required type="number" min={0} max={100} defaultValue={editing?.halfDayPercent ?? 50} className="form-control" /></label>
        <label className="grid gap-1 text-secondary font-semibold">{t('break')}<ValidatedInput name="breakMinutes" required relatedError={problem?.field === 'breakMinutes' ? problem.message : undefined} disabled={flex && paid} type="number" min={0} max={959} defaultValue={editing?.breakMinutes ?? 0} className="form-control" /></label>
        <label className="grid gap-1 text-secondary font-semibold">{t('grace')}<ValidatedInput name="graceMinutes" required disabled={flex && !bounded} type="number" min={0} max={120} defaultValue={editing?.graceMinutes ?? 0} className="form-control" /></label>
        <label className="grid gap-1 text-secondary font-semibold ">{t('overtime')}<ValidatedInput name="overtimeThresholdMinutes" required type="number" min={0} max={480} defaultValue={editing?.overtimeThresholdMinutes ?? 0} className="form-control" /></label>
        <fieldset className="col-span-full"><legend className="mb-2 text-secondary font-semibold">{t('workingDays')}</legend><div className="flex flex-wrap gap-x-4 gap-y-2">{days.map((day) => <label key={day} className="inline-flex min-h-11 items-center gap-2"><input type="checkbox" name={`day-${day}`} defaultChecked={editing ? editing.workingDays.includes(day) : day !== 'SAT' && day !== 'SUN'} />{t(day)}</label>)}</div></fieldset>
        <div className="col-span-full flex flex-wrap gap-2"><Button variant="primary" type="submit" disabled={create.isPending}>{create.isPending ? t('saving') : t('saveShift')}</Button>{editing && <Button type="button" onClick={() => selectEdit()}>{t('cancel')}</Button>}</div>
      </form>
    </section>

    <section className="mt-6" aria-labelledby="shift-list-title">
      <h2 id="shift-list-title" className="mb-4 section-title">{t('shifts')}</h2>
      {shifts.isPending ? <Feedback>{t('loading')}</Feedback> : shifts.isError ? <Feedback tone="error">{t('requestError')}</Feedback> : shifts.data.items.length === 0 ? <Feedback tone="empty">{t('noShifts')}</Feedback> : <ul className="ruled-list">
        {shifts.data.items.map((shift: ShiftResponse) => <li key={shift.id} className="grid items-center gap-3 py-3 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto]"><div><p className="font-semibold">{shift.name}</p><p className="text-meta text-ink-muted">{shift.workingDays.map((day) => t(day)).join(', ')}</p></div><p className="text-sm tabular-nums">{shift.flexWindowMinutes != null ? t('target', { minutes: shift.durationMinutes - shift.breakMinutes }) : t('timeRangeLabel', { start: shift.startTime, end: shift.endTime })}{shift.flexWindowMinutes == null && shift.overnight ? `, ${t('overnight')}` : ''}<span className="mt-1 block text-ink-muted">{t('breakLine', { minutes: shift.breakMinutes })}</span></p><div className="flex flex-wrap gap-2"><Button onClick={() => selectEdit(shift)}>{t('edit')}</Button><Button variant="danger" disabled={remove.isPending} onClick={() => { setError(''); setNotice(''); remove.mutate(shift.id); }}>{t('deactivate')}</Button></div></li>)}
      </ul>}
    </section>

    <section className="mt-6" aria-labelledby="shift-assign-title">
      <h2 id="shift-assign-title" className="mb-4 section-title">{t('assign')}</h2>
      {shifts.isError || people.isError || invited.isError ? <Feedback tone="error">{t('requestError')}</Feedback> : shifts.isPending || people.isPending || invited.isPending ? <Feedback>{t('loading')}</Feedback> : shifts.data.items.length === 0 || activePeople.length === 0 ? <Feedback tone="empty">{t('peopleUnavailable')}</Feedback> : <form className="grid max-w-3xl gap-4 border-y border-rule py-4 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); if (selectedUsers.length && selectedShift) assign.mutate({ userIds: selectedUsers, shiftId: selectedShift, effectiveFrom }); }}>
        <label className="grid gap-1 text-secondary font-semibold">{t('shift')}<select required className="form-control" value={selectedShift} onChange={(event) => setSelectedShift(event.target.value)}><option value="">{t('chooseShift')}</option>{shifts.data.items.map((shift) => <option key={shift.id} value={shift.id}>{shift.name}</option>)}</select></label>
        <label className="grid gap-1 text-secondary font-semibold">{t('effectiveFrom')}<ValidatedInput required className="form-control" type="date" value={effectiveFrom} onChange={(event) => setEffectiveFrom(event.target.value)} /></label>
        <fieldset className="sm:col-span-2"><legend className="mb-2 text-secondary font-semibold">{t('people')}</legend><div className="grid max-h-64 gap-1 overflow-auto border-y border-rule">{activePeople.map((person) => <label key={person.id} className="flex min-h-11 items-center gap-3 px-2"><input type="checkbox" checked={selectedUsers.includes(person.id)} onChange={(event) => setSelectedUsers((current) => event.target.checked ? [...current, person.id] : current.filter((id) => id !== person.id))} /><span>{options.get(person.id)}{person.status === 'INVITED' ? `, ${t('invited')}` : ''}</span></label>)}</div></fieldset>
        <div className="sm:col-span-2"><Button variant="primary" type="submit" disabled={!selectedUsers.length || assign.isPending}>{assign.isPending ? t('saving') : t('assignSelected', { count: selectedUsers.length })}</Button></div>
      </form>}
    </section>
    <p className="mt-6 text-meta text-ink-muted">{t('dateNote', { date: format.dateTime(new Date(`${effectiveFrom}T00:00:00Z`), { dateStyle: 'medium', timeZone: 'UTC' }) })}</p>
  </>;
}
