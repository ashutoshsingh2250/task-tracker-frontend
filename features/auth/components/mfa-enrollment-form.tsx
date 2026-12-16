'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ActionLink, Button } from '../../../components/button';
import type { MfaEnrollmentResponse, MfaCodeDto, RecoveryCodesResponse } from '../../../lib/api/generated/types.gen';
import { ApiError, apiRequest } from '../../../lib/api/http';

const codeSchema = z.object({ code: z.string().trim().min(1) });
type CodeValues = z.infer<typeof codeSchema>;

export function MfaEnrollmentForm() {
  const t = useTranslations('Mfa');
  const [enrollment, setEnrollment] = useState<MfaEnrollmentResponse | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);
  const { register, handleSubmit, setError: setFormError, formState: { errors, isSubmitting } } = useForm<CodeValues>({
    resolver: zodResolver(codeSchema),
    defaultValues: { code: '' },
  });

  async function beginEnrollment() {
    setError('');
    setStarting(true);
    try {
      const result = await apiRequest<MfaEnrollmentResponse>('/api/v1/auth/mfa/enroll', { method: 'POST' });
      setEnrollment(result);
    } catch (cause) {
      setError(cause instanceof ApiError && cause.status >= 500 ? t('serviceError') : t('enrollmentError'));
    } finally {
      setStarting(false);
    }
  }

  const confirmEnrollment = handleSubmit(async ({ code }) => {
    setError('');
    try {
      const body: MfaCodeDto = { code };
      const result = await apiRequest<RecoveryCodesResponse>('/api/v1/auth/mfa/confirm', { method: 'POST', body });
      setRecoveryCodes(result.recoveryCodes);
    } catch (cause) {
      setFormError('root.server', { message: cause instanceof ApiError && cause.status >= 500 ? t('serviceError') : t('invalidCode') });
    }
  });

  if (recoveryCodes) {
    return (
      <section className="w-full max-w-lg border border-rule bg-surface p-6 sm:p-9">
        <h1 className="font-display text-title font-bold">{t('recoveryCodesTitle')}</h1>
        <p className="mt-2 text-sm leading-6 text-ink-muted">{t('recoveryCodesHint')}</p>
        <ol className="mt-5 space-y-2 border-s border-rule ps-4 text-sm text-ink-muted"><li>{t('stepConnect')}</li><li>{t('stepVerify')}</li><li aria-current="step" className="font-semibold text-ink">{t('stepSaveCodes')}</li></ol>
        <ul className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2" aria-label={t('recoveryCodesTitle')}>
          {recoveryCodes.map((recoveryCode) => <li key={recoveryCode} className="border border-rule bg-paper p-3 font-mono text-sm">{recoveryCode}</li>)}
        </ul>
        <ActionLink variant="primary" href="/" className="mt-6">{t('returnHome')}</ActionLink>
      </section>
    );
  }

  return (
    <section className="w-full max-w-lg border border-rule bg-surface p-6 sm:p-9">
      <h1 className="font-display text-title font-bold">{t('enrollmentTitle')}</h1>
      <p className="mt-2 text-sm leading-6 text-ink-muted">{t('enrollmentHint')}</p>
      {!enrollment ? (
        <>
          <ol className="mt-5 space-y-2 border-s border-rule ps-4 text-sm text-ink-muted"><li>{t('stepConnect')}</li><li>{t('stepVerify')}</li><li>{t('stepSaveCodes')}</li></ol>
          {error && <p role="alert" className="mt-4 text-sm text-flagged">{error}</p>}
          <Button type="button" variant="primary" onClick={beginEnrollment} disabled={starting} className="mt-6">{starting ? t('startingEnrollment') : t('startEnrollment')}</Button>
        </>
      ) : (
        <form onSubmit={confirmEnrollment} className="mt-6">
          <ol className="mb-5 space-y-2 border-s border-rule ps-4 text-sm text-ink-muted"><li>{t('stepConnect')}</li><li aria-current="step" className="font-semibold text-ink">{t('stepVerify')}</li><li>{t('stepSaveCodes')}</li></ol>
          <p className="text-sm text-ink-muted">{t('scanQrHint')}</p>
          <a href={enrollment.otpauthUri} target="_blank" rel="noreferrer" className="mt-3 inline-block break-all text-sm font-semibold underline underline-offset-4">{t('openAuthenticator')}</a>
          <p className="mt-2 text-sm text-ink-muted">{t('authenticatorLinkFallback')}</p>
          <label htmlFor="mfa-manual-secret" className="mt-5 block text-sm font-semibold">{t('manualSecret')}</label>
          <code id="mfa-manual-secret" className="mt-2 block select-all border border-rule bg-paper p-3 font-mono text-sm">{enrollment.secret}</code>
          <label htmlFor="mfa-enrollment-code" className="mt-5 block text-sm font-semibold">{t('code')}</label>
          <input id="mfa-enrollment-code" autoComplete="one-time-code" inputMode="numeric" aria-invalid={Boolean(errors.code)} {...register('code')} className="mt-2 h-12 w-full border border-rule bg-paper px-3 tabular-nums" />
          {errors.code && <p className="mt-1 text-sm text-flagged">{t('invalidCode')}</p>}
          {errors.root?.server && <p role="alert" className="mt-4 text-sm text-flagged">{errors.root.server.message}</p>}
          <Button type="submit" variant="primary" disabled={isSubmitting} className="mt-6 w-full">{isSubmitting ? t('confirmingEnrollment') : t('confirmEnrollment')}</Button>
        </form>
      )}
    </section>
  );
}
