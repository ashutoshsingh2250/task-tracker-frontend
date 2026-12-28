'use client';

import { useFormMutation } from '../../lib/use-form-mutation';

import { ValidatedInput } from '../validated-input';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFormatter, useTranslations } from 'next-intl';
import { useRef, useState, type FormEvent } from 'react';
import { createHoliday, holidayKeys, listHolidays, removeHoliday, updateHoliday } from '../../features/attendance/holidays-api';
import { listSites, orgKeys } from '../../features/org/api/org';
import type { HolidayResponse } from '../../lib/api/generated/types.gen';
import { ApiError } from '../../lib/api/http';
import { Button } from '../button';
import { AdminLocalNav } from '../admin-local-nav';
import { Feedback, PageHeader, TableFrame } from '../page-surface';

export function HolidaysAdminScreen() {
  const t = useTranslations('Holidays');
  const format = useFormatter();
  const client = useQueryClient();
  const sites = useQuery({ queryKey: orgKeys.sites(), queryFn: () => listSites() });
  const holidays = useInfiniteQuery({
    queryKey: holidayKeys.all,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => listHolidays(pageParam),
    getNextPageParam: (page) => page.nextCursor,
  });
  const [editing, setEditing] = useState<HolidayResponse | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const createForm = useRef<HTMLFormElement>(null);

  const refresh = () => client.invalidateQueries({ queryKey: holidayKeys.all });
  const mutationError = (cause: unknown) => {
    setNotice('');
    setError(cause instanceof ApiError && cause.status === 409 ? t('duplicate')
      : cause instanceof ApiError && cause.status === 403 ? t('permissionDenied') : t('requestError'));
  };
  const create = useFormMutation({ mutationFn: createHoliday, onSuccess: async () => { setNotice(t('created')); setError(''); createForm.current?.reset(); await refresh(); }, onError: mutationError });
  const update = useFormMutation({ mutationFn: ({ id, name, date }: { id: string; name: string; date: string }) => updateHoliday(id, { name, date }), onSuccess: async () => { setNotice(t('updated')); setError(''); setEditing(null); await refresh(); }, onError: mutationError });
  const remove = useFormMutation({ mutationFn: removeHoliday, onSuccess: async () => { setNotice(t('deleted')); setError(''); await refresh(); }, onError: mutationError });
  const rows = holidays.data?.pages.flatMap((page) => page.items) ?? [];

  function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get('name') ?? '').trim();
    const date = String(data.get('date') ?? '');
    if (!name || !date) return;
    setError(''); setNotice('');
    create.mutate({ name, date, siteId: String(data.get('siteId') ?? '') || null });
  }

  function submitUpdate(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get('name') ?? '').trim();
    const date = String(data.get('date') ?? '');
    if (!name || !date) return;
    setError(''); setNotice('');
    update.mutate({ id, name, date });
  }

  function scopeLabel(holiday: HolidayResponse) {
    return holiday.siteId ? sites.data?.items.find((site) => site.id === holiday.siteId)?.name ?? t('siteScope') : t('tenantScope');
  }

  return <>
    <PageHeader title={t('title')} navigation={<AdminLocalNav current="holidays" />} />
    <section className="mt-6" aria-labelledby="holiday-create-title">
      <h2 id="holiday-create-title" className="section-title">{t('add')}</h2>
      <form ref={createForm} onSubmit={submitCreate} className="field-grid holiday-fields mt-4">
        <label className="min-w-0 text-secondary font-semibold">{t('name')}<ValidatedInput name="name" maxLength={100} required className="form-control mt-2 block w-full font-normal" /></label>
        <label className="min-w-0 text-secondary font-semibold">{t('date')}<ValidatedInput name="date" type="date" required className="form-control mt-2 block w-full font-normal" /></label>
        <label className="min-w-0 text-secondary font-semibold">{t('scope')}<select name="siteId" defaultValue="" disabled={sites.isPending || sites.isError} className="form-control mt-2 block w-full font-normal"><option value="">{t('tenantScope')}</option>{(sites.data?.items ?? []).map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}</select></label>
        {sites.isError && <div className="col-span-full"><Feedback tone="error">{t('sitesError')}</Feedback></div>}
        <div className="col-span-full"><Button type="submit" variant="primary" disabled={create.isPending}>{create.isPending ? t('saving') : t('save')}</Button></div>
      </form>
    </section>
    {notice && <Feedback className="mt-4">{notice}</Feedback>}
    {error && <Feedback tone="error" className="mt-4">{error}</Feedback>}
    <section className="mt-6" aria-labelledby="holiday-list-title">
      <h2 id="holiday-list-title" className="section-title">{t('list')}</h2>
      {holidays.isPending ? <Feedback className="mt-3">{t('loading')}</Feedback>
        : holidays.isError ? <Feedback className="mt-3" tone="error">{t('requestError')}</Feedback>
        : !rows.length ? <Feedback className="mt-3" tone="empty">{t('empty')}</Feedback>
        : <TableFrame label={t('list')} className="mt-3"><table className="w-full text-start text-secondary">
          <thead><tr><th className="px-2 py-3 text-start font-semibold">{t('date')}</th><th className="px-2 py-3 text-start font-semibold">{t('name')}</th><th className="px-2 py-3 text-start font-semibold">{t('scope')}</th><th className="px-2 py-3 text-start font-semibold">{t('actions')}</th></tr></thead>
          <tbody className="divide-y divide-rule">{rows.map((holiday) => <tr key={holiday.id}>
            {editing?.id === holiday.id ? <td colSpan={4} className="px-2 py-3"><form className="grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto]" onSubmit={(event) => submitUpdate(event, holiday.id)}>
              <label className="text-meta font-semibold">{t('name')}<ValidatedInput name="name" defaultValue={holiday.name} required maxLength={100} className="form-control mt-1 block w-full font-normal" /></label>
              <label className="text-meta font-semibold">{t('date')}<ValidatedInput name="date" type="date" defaultValue={holiday.date} required className="form-control mt-1 block w-full font-normal" /></label>
              <Button type="submit" variant="primary" disabled={update.isPending}>{t('save')}</Button>
              <Button onClick={() => setEditing(null)}>{t('cancel')}</Button>
            </form></td> : <>
              <td className="px-2 py-3">{format.dateTime(new Date(`${holiday.date}T00:00:00Z`), { dateStyle: 'medium', timeZone: 'UTC' })}</td>
              <td className="px-2 py-3">{holiday.name}</td>
              <td className="px-2 py-3">{scopeLabel(holiday)}</td>
              <td className="px-2 py-2"><div className="flex flex-wrap gap-2">{confirmDeleteId === holiday.id ? <><Button variant="danger" disabled={remove.isPending} onClick={() => { setError(''); setNotice(''); remove.mutate(holiday.id); setConfirmDeleteId(null); }}>{t('confirmDelete')}</Button><Button onClick={() => setConfirmDeleteId(null)}>{t('cancel')}</Button></> : <><Button disabled={remove.isPending} onClick={() => { setError(''); setNotice(''); setConfirmDeleteId(null); setEditing(holiday); }}>{t('edit')}</Button><Button variant="danger" disabled={remove.isPending} onClick={() => { setError(''); setNotice(''); setConfirmDeleteId(holiday.id); }}>{t('delete')}</Button></>}</div></td>
            </>}
          </tr>)}</tbody>
        </table></TableFrame>}
      {holidays.hasNextPage && <Button className="mt-3" disabled={holidays.isFetchingNextPage} onClick={() => void holidays.fetchNextPage()}>{t('more')}</Button>}
    </section>
  </>;
}
