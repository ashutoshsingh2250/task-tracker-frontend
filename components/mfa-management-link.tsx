'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import type { MeResponse } from '../lib/api/generated/types.gen';
import { apiRequest } from '../lib/api/http';

export function MfaManagementLink() {
  const t = useTranslations('Session');
  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => apiRequest<MeResponse>('/api/v1/auth/me'),
    retry: false,
  });

  if (meQuery.data?.mfaEnabled !== false) return null;

  return (
    <Link href="/security/mfa" className="mt-6 inline-flex min-h-11 items-center border border-ink px-4 py-2 text-sm font-semibold underline underline-offset-4">
      {t('manageMfa')}
    </Link>
  );
}
