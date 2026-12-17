'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { ApiError, apiRequest } from '../lib/api/http';
import type { SessionResponse } from '../lib/api/generated/types.gen';
import { SignOutProvider } from './sign-out-context';

export function AuthenticatedSession({ children }: { children: ReactNode }) {
  const t = useTranslations('Session');
  const router = useRouter();
  const pathname = usePathname();
  const tenantMatch = pathname.match(/^\/t\/([^/]+)/);
  const tenantSlug = tenantMatch?.[1] ?? 'default';
  const loginPath = `/t/${encodeURIComponent(tenantSlug)}/login`;
  const queryClient = useQueryClient();
  const [signOutError, setSignOutError] = useState('');
  const sessionQuery = useQuery({
    queryKey: ['auth', 'session'],
    queryFn: () => apiRequest<SessionResponse>('/api/v1/auth/session'),
    retry: false,
    refetchOnWindowFocus: false,
  });
  useEffect(() => {
    if (sessionQuery.isError) {
      if (sessionQuery.error instanceof ApiError && sessionQuery.error.status === 403 && sessionQuery.error.problem?.type === 'urn:task-tracker:problem:mfa-required') {
        const returnTo = `${pathname}${window.location.search}`;
        const mfaUrl = new URL(`/t/${encodeURIComponent(tenantSlug)}/login/mfa`, window.location.origin);
        mfaUrl.searchParams.set('returnTo', returnTo);
        router.replace(`${mfaUrl.pathname}${mfaUrl.search}`);
        return;
      }
      const returnTo = `${pathname}${window.location.search}`;
      const loginUrl = new URL(loginPath, window.location.origin);
      loginUrl.searchParams.set('returnTo', returnTo);
      router.replace(`${loginUrl.pathname}${loginUrl.search}`);
      return;
    }
    if (sessionQuery.data?.hasAttendanceConsent === false && pathname !== '/consent') {
      const consentUrl = new URL('/consent', window.location.origin);
      consentUrl.searchParams.set('returnTo', `${pathname}${window.location.search}`);
      router.replace(`${consentUrl.pathname}${consentUrl.search}`);
    }
  }, [loginPath, pathname, router, sessionQuery.data?.hasAttendanceConsent, sessionQuery.error, sessionQuery.isError, tenantSlug]);
  function finishSignOut() {
    setSignOutError('');
    queryClient.clear();
    router.replace(loginPath);
    router.refresh();
  }
  const signOut = useMutation({
    mutationFn: () => apiRequest<void>('/api/v1/auth/logout', { method: 'POST' }),
    onSuccess: finishSignOut,
    onError: (cause) => {
      if (cause instanceof ApiError && cause.status === 401) {
        finishSignOut();
        return;
      }
      const message = cause instanceof ApiError ? t('serviceError') : t('connectionError');
      setSignOutError(message);
    },
  });

  if (sessionQuery.isLoading) {
    return <main className="grid min-h-dvh place-items-center bg-paper p-4 text-sm text-ink-muted">{t('checking')}</main>;
  }
  if (sessionQuery.isError || !sessionQuery.data) {
    return (
      <main className="grid min-h-dvh place-items-center bg-paper p-4">
        <section className="w-full max-w-md border border-rule bg-surface p-6">
          <p role="alert" className="text-sm text-ink-muted">{t('expired')}</p>
          <button type="button" onClick={() => signOut.mutate()} disabled={signOut.isPending} className="mt-4 inline-flex min-h-11 items-center font-semibold underline underline-offset-4">{signOut.isPending ? t('signingOut') : t('signOut')}</button>
          {signOutError && <p role="alert" className="mt-3 text-sm text-flagged">{signOutError}</p>}
        </section>
      </main>
    );
  }
  if (sessionQuery.data.hasAttendanceConsent === false && pathname !== '/consent') {
    return <main className="grid min-h-dvh place-items-center bg-paper p-4 text-sm text-ink-muted">{t('checkingConsent')}</main>;
  }

  return (
    <>
      {signOutError && <p role="alert" className="border-b border-flagged bg-surface px-4 py-2 text-sm text-flagged">{signOutError}</p>}
      <SignOutProvider state={{ signOut: () => { setSignOutError(''); signOut.mutate(); }, isPending: signOut.isPending }}>{children}</SignOutProvider>
    </>
  );
}
