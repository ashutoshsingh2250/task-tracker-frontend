'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '../../../components/button';
import type { ConsentDto } from '../../../lib/api/generated/types.gen';
import type { SessionResponse } from '../../../lib/api/generated/types.gen';
import { ApiError, apiRequest } from '../../../lib/api/http';

const CONSENT_VERSION = 'phase1-attendance-1';
const consentSchema = (message: string) => z.object({ accepted: z.boolean().refine((accepted) => accepted, message) });
type ConsentValues = z.infer<ReturnType<typeof consentSchema>>;

export function ConsentForm() {
  const t = useTranslations('Consent');
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const [error, setError] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<ConsentValues>({ resolver: zodResolver(consentSchema(t('acceptRequired'))), defaultValues: { accepted: false } });

  const onSubmit = handleSubmit(async () => {
    setError('');
    try {
      const body: ConsentDto = { consentVersion: CONSENT_VERSION };
      await apiRequest<void>('/api/v1/auth/consent', { method: 'POST', body });
      const session = queryClient.getQueryData<SessionResponse>(['auth', 'session']);
      if (session) queryClient.setQueryData<SessionResponse>(['auth', 'session'], { ...session, hasAttendanceConsent: true });
      const tenantMatch = pathname.match(/^\/t\/([^/]+)\/consent$/);
      const tenantConsentPath = tenantMatch ? `/t/${encodeURIComponent(tenantMatch[1])}/consent` : null;
      const returnTo = searchParams.get('returnTo');
      const safeReturnTo = returnTo?.startsWith('/')
        && !returnTo.startsWith('//')
        && !returnTo.includes('\\')
        && !returnTo.includes('%5c')
        && !returnTo.includes('%2f%2f')
        && (!returnTo.startsWith('/t/') || (returnTo === tenantConsentPath && returnTo !== pathname))
        ? returnTo
        : '/';
      router.replace(safeReturnTo);
    } catch (cause) {
      setError(cause instanceof ApiError ? t('serviceError') : t('connectionError'));
    }
  });

  return (
    <form onSubmit={onSubmit}>
      <h1 className="font-display text-title font-bold">{t('title')}</h1>
      <p className="mt-4 text-sm leading-6 text-ink-muted">{t('locationPurpose')}</p>
      <p className="mt-3 text-sm leading-6 text-ink-muted">{t('attendancePurpose')}</p>
      <p className="mt-3 text-sm leading-6 text-ink-muted">{t('privacyNotice')}</p>
      <label className="mt-7 flex min-h-12 items-start gap-3 border-y border-rule py-4 text-sm leading-6">
        <input type="checkbox" aria-invalid={Boolean(errors.accepted)} aria-describedby={errors.accepted ? 'consent-error' : undefined} {...register('accepted')} className="mt-1 size-5 accent-primary" />
        <span>{t('acceptLabel')}</span>
      </label>
      {errors.accepted && <p id="consent-error" role="alert" className="mt-2 text-sm text-flagged">{errors.accepted.message}</p>}
      {error && <p role="alert" className="mt-4 text-sm text-flagged">{error}</p>}
      <Button type="submit" variant="primary" disabled={isSubmitting} className="mt-6 w-full">{isSubmitting ? t('submitting') : t('continue')}</Button>
    </form>
  );
}
