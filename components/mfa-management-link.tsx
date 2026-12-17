'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useAuthMe } from './use-auth-me';

export function MfaManagementLink() {
  const t = useTranslations('Session');
  const meQuery = useAuthMe();

  if (meQuery.data?.mfaEnabled !== false) return null;

  return (
    <Link href="/security/mfa" className="inline-flex min-h-11 w-full items-center rounded-control px-3 py-2 text-sm font-semibold text-ink hover:bg-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
      {t('manageMfa')}
    </Link>
  );
}
