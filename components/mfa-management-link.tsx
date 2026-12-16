'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useAuthMe } from './use-auth-me';

export function MfaManagementLink() {
  const t = useTranslations('Session');
  const meQuery = useAuthMe();

  if (meQuery.data?.mfaEnabled !== false) return null;

  return (
    <Link href="/security/mfa" className="inline-flex min-h-11 items-center py-2 text-secondary font-semibold underline underline-offset-4">
      {t('manageMfa')}
    </Link>
  );
}
