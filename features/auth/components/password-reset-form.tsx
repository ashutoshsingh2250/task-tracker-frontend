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

  return (
    <main className="grid min-h-dvh place-items-center bg-paper p-4">
      <section className="w-full max-w-lg border border-rule bg-surface p-6 sm:p-9">
        {resetComplete ? null : <Link href={`/t/${encodeURIComponent(tenantSlug)}/login`} className="text-sm text-ink-muted underline underline-offset-4">{t('backToSignIn')}</Link>}
        <h1 className="mt-7 font-display text-title font-bold">{resetComplete ? t('successTitle') : requested ? t('setPassword') : invitation ? t('inviteTitle') : t('requestCode')}</h1>
        <p className="mt-2 text-sm leading-6 text-ink-muted">{resetComplete ? t('success') : requested ? t('confirmHint') : invitation ? t('inviteHint', { slug: tenantSlug }) : t('requestHint')}</p>

        {resetComplete ? (
          <Link href={`/t/${encodeURIComponent(tenantSlug)}/login`} className="mt-6 inline-flex min-h-11 items-center justify-center border border-ink bg-ink px-4 py-2 text-sm font-semibold text-surface">{t('backToSignIn')}</Link>
        ) : !requested ? (
          <form onSubmit={requestCode} className="mt-6">
            <label htmlFor="reset-identifier" className="block text-sm font-semibold">{t('identifier')}</label>
            <input id="reset-identifier" autoComplete="username" {...requestForm.register('identifier')} className="mt-2 h-12 w-full border border-rule bg-paper px-3" />
            {requestForm.formState.errors.identifier && <p className="mt-1 text-sm text-flagged">{t('required')}</p>}
            {requestForm.formState.errors.root?.server && <p role="alert" className="mt-4 text-sm text-flagged">{requestForm.formState.errors.root.server.message}</p>}
            <button type="submit" disabled={requestForm.formState.isSubmitting} className="mt-6 min-h-11 w-full border border-ink bg-ink px-4 py-2 text-sm font-semibold text-surface disabled:opacity-55">{requestForm.formState.isSubmitting ? t('sending') : t('sendCode')}</button>
          </form>
        ) : (
          <form onSubmit={confirmReset} className="mt-6">
            <p role="status" aria-live="polite" className="mb-5 border-s-2 border-status-progress bg-paper p-3 text-sm text-ink-muted">{t('requestAccepted')}</p>
            <label htmlFor="reset-identifier-confirm" className="block text-sm font-semibold">{t('identifier')}</label>
            <input id="reset-identifier-confirm" autoComplete="username" {...confirmForm.register('identifier')} className="mt-2 h-12 w-full border border-rule bg-paper px-3" />
            <label htmlFor="reset-code" className="mt-5 block text-sm font-semibold">{t('code')}</label>
            <input id="reset-code" autoComplete="one-time-code" inputMode="numeric" {...confirmForm.register('code')} className="mt-2 h-12 w-full border border-rule bg-paper px-3 tabular-nums" />
            <label htmlFor="new-password" className="mt-5 block text-sm font-semibold">{t('newPassword')}</label>
            <PasswordInput id="new-password" autoComplete="new-password" {...confirmForm.register('newPassword')} className="h-12 w-full border border-rule bg-paper px-3" showLabel={t('showPassword')} hideLabel={t('hidePassword')} />
            {confirmForm.formState.errors.newPassword && <p className="mt-1 text-sm text-flagged">{t('passwordLength')}</p>}
            <label htmlFor="confirm-password" className="mt-5 block text-sm font-semibold">{t('confirmPassword')}</label>
            <PasswordInput id="confirm-password" autoComplete="new-password" {...confirmForm.register('confirmPassword')} className="h-12 w-full border border-rule bg-paper px-3" showLabel={t('showPassword')} hideLabel={t('hidePassword')} />
            {confirmForm.formState.errors.confirmPassword && <p className="mt-1 text-sm text-flagged">{t('passwordMismatch')}</p>}
            {confirmationError && <p role="status" className="mt-4 text-sm text-flagged">{confirmationError}</p>}
            <button type="submit" disabled={confirmForm.formState.isSubmitting} className="mt-6 min-h-11 w-full border border-ink bg-ink px-4 py-2 text-sm font-semibold text-surface disabled:opacity-55">{confirmForm.formState.isSubmitting ? t('saving') : t('savePassword')}</button>
          </form>
        )}
      </section>
    </main>
  );
}
