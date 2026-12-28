'use client';

import { ValidatedInput } from '../../components/validated-input';
import { WorkDialog } from '../../components/work-dialog';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Button } from '../../components/button';
import { Feedback } from '../../components/page-surface';
import type { CreateLeaveTypeDto, LeaveTypeResponse } from '../../lib/api/generated/types.gen';
import { ApiError, apiRequest } from '../../lib/api/http';
import { leaveKeys } from './api';

export function LeaveTypeForm() {
  const t = useTranslations('Leave');
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const create = useMutation({
    mutationFn: (body: CreateLeaveTypeDto) => apiRequest<LeaveTypeResponse>('/api/v1/leave/types', { method: 'POST', body }),
    onSuccess: async () => {
      setOpen(false);
      setSaved(true);
      await client.invalidateQueries({ queryKey: leaveKeys.all });
    },
  });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (create.isPending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get('name')).trim();
    const code = String(data.get('code')).trim();
    if (!name || !code) return;
    setSaved(false);
    try {
      await create.mutateAsync({
        name, code,
        accrual: data.get('accrual') as CreateLeaveTypeDto['accrual'],
        accrualDays: Number(data.get('days')),
        allowHalfDay: data.has('allowHalfDay'),
        requiresHrApproval: data.has('requiresHrApproval'),
      });
      form.reset();
    } catch {
      // The mutation exposes the error while retaining the entered values.
    }
  }

  const errorType = create.error instanceof ApiError ? create.error.problem?.type?.split(':').at(-1) : undefined;
  const errorMessage = errorType === 'leave-type-name-taken' ? t('nameTaken') : errorType === 'leave-type-code-taken' ? t('codeTaken') : t('requestError');
  return (
    <>
      <Button aria-haspopup="dialog" onClick={() => { create.reset(); setSaved(false); setOpen(true); }}>{t('createType')}</Button>
      {saved && <Feedback>{t('typeCreated')}</Feedback>}
      {open && <WorkDialog label={t('createType')} close={() => setOpen(false)} busy={create.isPending}>
        <h2 className="mb-4">{t('createType')}</h2>
      <form onSubmit={(event) => void submit(event)} className="space-y-3 pb-4">
        {create.isError && <Feedback tone="error">{errorMessage}</Feedback>}
        <fieldset disabled={create.isPending} className="min-w-0 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="min-w-0 text-secondary font-semibold">
              {t('typeName')}<ValidatedInput name="name" required maxLength={100} className="form-control mt-2 block w-full" />
            </label>
            <label className="min-w-0 text-secondary font-semibold">
              {t('typeCode')}<ValidatedInput name="code" required maxLength={20} className="form-control mt-2 block w-full" />
            </label>
            <label className="min-w-0 text-secondary font-semibold">
              {t('accrual')}
              <select name="accrual" defaultValue="YEARLY" className="form-control mt-2 block w-full">
                <option value="MONTHLY">{t('monthly')}</option>
                <option value="YEARLY">{t('yearly')}</option>
                <option value="ON_JOIN">{t('onJoin')}</option>
              </select>
            </label>
            <label className="min-w-0 text-secondary font-semibold">
              {t('accrualDays')}<ValidatedInput type="number" name="days" min={0} max={100} step={1} required className="form-control mt-2 block w-full" />
            </label>
          </div>
          <label className="flex min-h-11 items-center gap-3 text-secondary"><input type="checkbox" name="allowHalfDay" defaultChecked />{t('allowHalfDay')}</label>
          <label className="flex min-h-11 items-center gap-3 text-secondary"><input type="checkbox" name="requiresHrApproval" />{t('requiresHrApproval')}</label>
          <Button type="submit" variant="primary">{t('saveType')}</Button>
        </fieldset>
      </form>
      </WorkDialog>}
    </>
  );
}
