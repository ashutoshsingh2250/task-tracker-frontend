'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import type { PasswordResetConfirmDto, PasswordResetRequestDto } from '../../../lib/api/generated/types.gen';
import { ApiError, apiRequest } from '../../../lib/api/http';
import { ActionLink, Button } from '../../../components/button';
import { PasswordInput } from '../../../components/password-input';

const requestSchema = z.object({ tenantSlug: z.string().trim().min(1), identifier: z.string().trim().min(1) });
const confirmSchema = z.object({
  tenantSlug: z.string().trim().min(1),
  identifier: z.string().trim().min(1),
  code: z.string().trim().min(1),
  newPassword: z.string().min(12).max(128),
  confirmPassword: z.string(),
}).refine((values) => values.newPassword === values.confirmPassword, {
  path: ['confirmPassword'],
});

type RequestValues = z.infer<typeof requestSchema>;
type ConfirmValues = z.infer<typeof confirmSchema>;

export function PasswordResetForm({ tenantSlug }: { tenantSlug: string }) {
  const t = useTranslations('PasswordReset');
  const searchParams = useSearchParams();
  const invitation = searchParams.get('invite') === '1';
  const [requested, setRequested] = useState(searchParams.has('code'));
  const [resetComplete, setResetComplete] = useState(false);
  const [confirmationError, setConfirmationError] = useState('');
  const requestForm = useForm<RequestValues>({
    resolver: zodResolver(requestSchema),
    defaultValues: { tenantSlug, identifier: '' },
  });
  const confirmForm = useForm<ConfirmValues>({
    resolver: zodResolver(confirmSchema),
    defaultValues: {
      tenantSlug,
      identifier: '',
      code: searchParams.get('code') ?? '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  const requestCode = requestForm.handleSubmit(async (values) => {
    try {
      await apiRequest<void>('/api/v1/auth/password-reset/request', {
        method: 'POST',
        body: values satisfies PasswordResetRequestDto,
      });
      setRequested(true);
    } catch (cause) {
      requestForm.setError('root.server', {
        message: cause instanceof ApiError && cause.status === 429 ? t('rateLimited') : t('genericError'),
      });
    }
  });

  const confirmReset = confirmForm.handleSubmit(async ({ confirmPassword, ...values }) => {
    void confirmPassword;
    setConfirmationError('');
    try {
      await apiRequest<void>('/api/v1/auth/password-reset/confirm', {
        method: 'POST',
        body: values satisfies PasswordResetConfirmDto,
      });
      confirmForm.reset({ tenantSlug, identifier: values.identifier, code: values.code, newPassword: '', confirmPassword: '' });
      setResetComplete(true);
    } catch (cause) {
      setConfirmationError(cause instanceof ApiError && cause.status === 429 ? t('rateLimited') : cause instanceof ApiError ? t('invalidCode') : t('connectionError'));
    }
  });

  const requestErrors = requestForm.formState.errors;
  const confirmErrors = confirmForm.formState.errors;

  return (
    <>
      {resetComplete ? null : <Link href={`/t/${encodeURIComponent(tenantSlug)}/login`} className="inline-flex min-h-11 items-center text-sm text-ink-muted underline underline-offset-4">{t('backToSignIn')}</Link>}
      <h1 className={`${resetComplete ? '' : 'mt-4'} font-display text-title font-bold`}>{resetComplete ? t('successTitle') : requested ? t('setPassword') : invitation ? t('inviteTitle') : t('requestCode')}</h1>
      <p className="mt-2 text-sm leading-6 text-ink-muted">{resetComplete ? t('success') : requested ? t('confirmHint') : invitation ? t('inviteHint', { slug: tenantSlug }) : t('requestHint')}</p>

      {resetComplete ? (
        <ActionLink variant="primary" href={`/t/${encodeURIComponent(tenantSlug)}/login`} className="mt-6 w-full">{t('backToSignIn')}</ActionLink>
      ) : !requested ? (
        <form onSubmit={requestCode} className="mt-6">
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor="reset-identifier" className="text-sm font-semibold">{t('identifier')}</label>
            {requestErrors.identifier && <p id="reset-identifier-error" role="alert" className="text-sm text-flagged">{t('required')}</p>}
          </div>
          <input id="reset-identifier" autoComplete="username" {...requestForm.register('identifier')} aria-invalid={Boolean(requestErrors.identifier)} aria-describedby={requestErrors.identifier ? 'reset-identifier-error' : undefined} className="form-control mt-1 w-full font-normal" />
          {requestErrors.root?.server && <p role="alert" className="mt-4 text-sm text-flagged">{requestErrors.root.server.message}</p>}
          <Button type="submit" variant="primary" disabled={requestForm.formState.isSubmitting} className="mt-6 w-full">{requestForm.formState.isSubmitting ? t('sending') : t('sendCode')}</Button>
        </form>
      ) : (
        <form onSubmit={confirmReset} className="mt-6">
          <p role="status" aria-live="polite" className="mb-5 border-s-2 border-status-progress bg-paper p-3 text-sm text-ink-muted">{t('requestAccepted')}</p>
          <label htmlFor="reset-identifier-confirm" className="text-sm font-semibold">{t('identifier')}</label>
          <input id="reset-identifier-confirm" autoComplete="username" {...confirmForm.register('identifier')} className="form-control mt-1 w-full font-normal" />
          <div className="mt-5 flex items-baseline justify-between gap-3">
            <label htmlFor="reset-code" className="text-sm font-semibold">{t('code')}</label>
            {confirmErrors.code && <p id="reset-code-error" role="alert" className="text-sm text-flagged">{t('required')}</p>}
          </div>
          <input id="reset-code" autoComplete="one-time-code" inputMode="numeric" {...confirmForm.register('code')} aria-invalid={Boolean(confirmErrors.code)} aria-describedby={confirmErrors.code ? 'reset-code-error' : undefined} className="form-control mt-1 w-full font-normal" />
          <div className="mt-5 flex items-baseline justify-between gap-3">
            <label htmlFor="new-password" className="text-sm font-semibold">{t('newPassword')}</label>
            {confirmErrors.newPassword && <p id="new-password-error" role="alert" className="text-sm text-flagged">{t('passwordLength')}</p>}
          </div>
          <PasswordInput id="new-password" autoComplete="new-password" {...confirmForm.register('newPassword')} aria-invalid={Boolean(confirmErrors.newPassword)} aria-describedby={confirmErrors.newPassword ? 'new-password-error' : undefined} className="form-control w-full font-normal" showLabel={t('showPassword')} hideLabel={t('hidePassword')} />
          <div className="mt-5 flex items-baseline justify-between gap-3">
            <label htmlFor="confirm-password" className="text-sm font-semibold">{t('confirmPassword')}</label>
            {confirmErrors.confirmPassword && <p id="confirm-password-error" role="alert" className="text-sm text-flagged">{t('passwordMismatch')}</p>}
          </div>
          <PasswordInput id="confirm-password" autoComplete="new-password" {...confirmForm.register('confirmPassword')} aria-invalid={Boolean(confirmErrors.confirmPassword)} aria-describedby={confirmErrors.confirmPassword ? 'confirm-password-error' : undefined} className="form-control w-full font-normal" showLabel={t('showPassword')} hideLabel={t('hidePassword')} />
          {confirmationError && <p role="alert" className="mt-4 text-sm text-flagged">{confirmationError}</p>}
          <Button type="submit" variant="primary" disabled={confirmForm.formState.isSubmitting} className="mt-6 w-full">{confirmForm.formState.isSubmitting ? t('saving') : t('savePassword')}</Button>
        </form>
      )}
    </>
  );
}
