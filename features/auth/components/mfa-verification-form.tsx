'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ApiError, apiRequest } from '../../../lib/api/http';
import type { MfaVerifyDto } from '../../../lib/api/generated/types.gen';

const verificationSchema = z.object({ code: z.string().trim().min(1) });
type VerificationValues = z.infer<typeof verificationSchema>;

export function MfaVerificationForm() {
  const t = useTranslations('Mfa');
  const sessionT = useTranslations('Session');
  const router = useRouter();
  const { slug } = useParams<{ slug: string }>();
  const searchParams = useSearchParams();
  const returnTo = searchParams.get('returnTo');
  const consentPath = `/t/${encodeURIComponent(slug)}/consent`;
  const safeReturnTo = returnTo?.startsWith('/')
    && !returnTo.startsWith('//')
    && !returnTo.includes('\\')
    && !returnTo.includes('%5c')
    && !returnTo.includes('%2f%2f')
    && (!returnTo.startsWith('/t/') || returnTo === consentPath)
    ? returnTo
    : '/';
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<VerificationValues>({ resolver: zodResolver(verificationSchema), defaultValues: { code: '' } });

  const onSubmit = handleSubmit(async ({ code }) => {
    const body: MfaVerifyDto = recoveryMode ? { recoveryCode: code } : { code };
    try {
      await apiRequest<void>('/api/v1/auth/mfa/verify', { method: 'POST', body });
      router.replace(safeReturnTo);
    } catch (cause) {
      const message = cause instanceof ApiError && cause.status === 429
        ? t('rateLimited')
        : cause instanceof ApiError && cause.status >= 500
            ? t('serviceError')
            : cause instanceof ApiError
              ? t('invalidCode')
              : t('connectionError');
      setError('root.server', { message });
    }
  });

  async function signOut() {
    setSigningOut(true);
    try {
      await apiRequest<void>('/api/v1/auth/logout', { method: 'POST' });
    } catch {
      // Clear the local flow even if the session has already expired.
    } finally {
      router.replace(`/t/${encodeURIComponent(slug)}/login`);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-paper p-4">
      <form onSubmit={onSubmit} className="w-full max-w-md border border-rule bg-surface p-6 sm:p-9">
        <h1 className="font-display text-title font-bold">{t('title')}</h1>
        <p className="mt-2 text-sm leading-6 text-ink-muted">{recoveryMode ? t('recoveryHint') : t('authenticatorHint')}</p>
        <label htmlFor="mfa-code" className="mt-7 block text-sm font-semibold">{recoveryMode ? t('recoveryCode') : t('code')}</label>
        <input id="mfa-code" autoComplete={recoveryMode ? 'off' : 'one-time-code'} inputMode={recoveryMode ? 'text' : 'numeric'} aria-invalid={Boolean(errors.code)} aria-describedby={errors.code ? 'mfa-code-error' : undefined} {...register('code')} className="mt-2 h-12 w-full border border-rule bg-paper px-3 tabular-nums" />
        {errors.code && <p id="mfa-code-error" className="mt-1 text-sm text-flagged">{errors.code.message ?? t('invalidCode')}</p>}
        {errors.root?.server && <p role="alert" className="mt-4 border-s-2 border-flagged bg-paper p-3 text-sm text-flagged">{errors.root.server.message}</p>}
        <button type="button" onClick={() => { setRecoveryMode((current) => !current); reset(); }} className="mt-4 min-h-11 text-sm underline underline-offset-4">{recoveryMode ? t('useAuthenticator') : t('useRecovery')}</button>
        <button type="submit" disabled={isSubmitting} className="mt-6 inline-flex min-h-11 w-full items-center justify-center border border-ink bg-ink px-4 py-2 text-sm font-semibold text-surface disabled:cursor-not-allowed disabled:opacity-55">{isSubmitting ? t('submitting') : t('submit')}</button>
        <button type="button" onClick={signOut} disabled={signingOut} className="mt-4 min-h-11 text-sm font-semibold underline underline-offset-4">{signingOut ? sessionT('signingOut') : t('signOut')}</button>
      </form>
    </main>
  );
}
