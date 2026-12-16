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
import { Button } from '../../../components/button';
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
    <form onSubmit={onSubmit}>
      <h1 className="font-display text-title font-bold">{t('signIn')}</h1>
      <p className="mt-2 text-sm text-ink-muted">{t('signInHint')}</p>
      <div className="mt-8">
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor="tenant" className="text-sm font-semibold">{t('workspace')}</label>
          {errors.tenantSlug && <p id="tenant-error" role="alert" className="text-sm text-flagged">{t('required')}</p>}
        </div>
        <input id="tenant" autoComplete="organization" {...register('tenantSlug')} aria-invalid={Boolean(errors.tenantSlug)} aria-describedby={errors.tenantSlug ? 'tenant-error' : undefined} className="form-control mt-1 w-full font-normal" />
      </div>
      <div className="mt-5">
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor="identifier" className="text-sm font-semibold">{t('identifier')}</label>
          {errors.identifier && <p id="identifier-error" role="alert" className="text-sm text-flagged">{t('required')}</p>}
        </div>
        <input id="identifier" autoComplete="username" {...register('identifier')} aria-invalid={Boolean(errors.identifier)} aria-describedby={errors.identifier ? 'identifier-error' : undefined} className="form-control mt-1 w-full font-normal" />
      </div>
      <div className="mt-5">
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor="password" className="text-sm font-semibold">{t('password')}</label>
          {errors.password && <p id="password-error" role="alert" className="text-sm text-flagged">{t('required')}</p>}
        </div>
        <PasswordInput id="password" autoComplete="current-password" {...register('password')} aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? 'password-error' : undefined} className="form-control w-full font-normal" showLabel={t('showPassword')} hideLabel={t('hidePassword')} />
      </div>
      {errors.root?.server && <p role="alert" className="mt-4 border-s-2 border-flagged bg-paper p-3 text-sm text-flagged">{errors.root.server.message}</p>}
      <Button type="submit" variant="primary" disabled={isSubmitting} className="mt-7 w-full">
        {isSubmitting ? t('signingIn') : t('signIn')}
      </Button>
      <p className="mt-5 text-sm text-ink-muted">{t('resetHint')} <Link href={`/t/${encodeURIComponent(tenantSlug)}/login/reset`} className="font-semibold text-ink underline underline-offset-4">{t('resetLink')}</Link></p>
    </form>
  );
}
