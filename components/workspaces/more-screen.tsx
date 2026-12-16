'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { adminDestination, availableAdminDestinations, moreDestinations } from '../app-navigation';
import { MfaManagementLink } from '../mfa-management-link';
import { PageHeader } from '../page-surface';
import { useAuthMe } from '../use-auth-me';

export function MoreScreen() {
  const t = useTranslations('Navigation');
  const { data } = useAuthMe();
  const destinations = availableAdminDestinations(data?.permissions).length ? [...moreDestinations, adminDestination] : moreDestinations;

  return (
    <>
      <PageHeader title={t('more')} />
      <ul className="ruled-list mt-5">
        {destinations.map(({ key, href }) => <li key={key}><Link className="ledger-link" href={href}>{t(key)}</Link></li>)}
      </ul>
      <div className="mt-4 lg:hidden"><MfaManagementLink /></div>
    </>
  );
}
