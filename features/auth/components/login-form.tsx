'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import Link from 'next/link';
import type { LoginDto } from '../../../lib/api/generated/types.gen';
import { ApiError, apiRequest } from '../../../lib/api/http';
import { PasswordInput } from '../../../components/password-input';

const loginSchema = z.object({
  tenantSlug: z.string().trim().min(1),
  identifier: z.string().trim().min(1),
  password: z.string().min(1),
});

type LoginValues = z.infer<typeof loginSchema>;

export function LoginForm({ tenantSlug }: { tenantSlug: string }) {
  const t = useTranslations('Auth');
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnTo = searchParams.get('returnTo');
  const tenantPrefix = `/t/${encodeURIComponent(tenantSlug)}`;
  const safeReturnTo = returnTo?.startsWith('/')
    && !returnTo.startsWith('//')
    && !returnTo.includes('\\')
    && !returnTo.includes('%5c')
    && !returnTo.includes('%2f%2f')
    && (!returnTo.startsWith('/t/') || returnTo === `${tenantPrefix}/consent`)
    ? returnTo
    : '/';
  const {
    register,
    handleSubmit,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { tenantSlug, identifier: '', password: '' },
  });

  useEffect(() => setValue('tenantSlug', tenantSlug), [setValue, tenantSlug]);

  const onSubmit = handleSubmit(async (values) => {
    try {
      const result = await apiRequest<{ mfaRequired: boolean }>('/api/v1/auth/login', {
        method: 'POST',
        body: values satisfies LoginDto,
      });
      router.push(result.mfaRequired ? `/t/${encodeURIComponent(values.tenantSlug)}/login/mfa?returnTo=${encodeURIComponent(safeReturnTo)}` : safeReturnTo);
    } catch (cause) {
      const message = cause instanceof ApiError && cause.status === 429
        ? t('rateLimited')
        : cause instanceof ApiError && cause.status >= 500
            ? t('serviceError')
            : cause instanceof ApiError
              ? t('invalidCredentials')
              : t('connectionError');
      setError('root.server', { message });
    }
  });

  return (
    <form onSubmit={onSubmit} className="w-full max-w-md">
      <h2 className="font-display text-title font-bold">{t('signIn')}</h2>
      <p className="mt-2 text-sm text-ink-muted">{t('signInHint')}</p>
      <label htmlFor="tenant" className="mt-8 block text-sm font-semibold">{t('workspace')}</label>
      <input id="tenant" autoComplete="organization" {...register('tenantSlug')} className="mt-2 h-12 w-full border border-rule bg-paper px-3" aria-invalid={Boolean(errors.tenantSlug)} />
      {errors.tenantSlug && <p className="mt-1 text-sm text-flagged">{t('required')}</p>}
      <label htmlFor="identifier" className="mt-5 block text-sm font-semibold">{t('identifier')}</label>
      <input id="identifier" autoComplete="username" {...register('identifier')} className="mt-2 h-12 w-full border border-rule bg-paper px-3" aria-invalid={Boolean(errors.identifier)} />
      {errors.identifier && <p className="mt-1 text-sm text-flagged">{t('required')}</p>}
      <label htmlFor="password" className="mt-5 block text-sm font-semibold">{t('password')}</label>
      <PasswordInput id="password" autoComplete="current-password" {...register('password')} aria-invalid={Boolean(errors.password)} className="h-12 w-full border border-rule bg-paper px-3" showLabel={t('showPassword')} hideLabel={t('hidePassword')} />
      {errors.password && <p className="mt-1 text-sm text-flagged">{t('required')}</p>}
      {errors.root?.server && <p role="alert" className="mt-4 border-s-2 border-flagged bg-paper p-3 text-sm text-flagged">{errors.root.server.message}</p>}
      <button type="submit" disabled={isSubmitting} className="mt-7 inline-flex min-h-11 w-full items-center justify-center border border-ink bg-ink px-4 py-2 text-sm font-semibold text-surface disabled:cursor-not-allowed disabled:opacity-55">
        {isSubmitting ? t('signingIn') : t('signIn')}
      </button>
      <p className="mt-5 text-sm text-ink-muted">{t('resetHint')} <Link href={`/t/${encodeURIComponent(tenantSlug)}/login/reset`} className="font-semibold text-ink underline underline-offset-4">{t('resetLink')}</Link></p>
    </form>
  );
}
