'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { availableAdminDestinations } from '../app-navigation';
import { Feedback, PageHeader } from '../page-surface';
import { useAuthMe } from '../use-auth-me';
import { SetupChecklist } from './setup-checklist';

export function AdminScreen() {
  const t = useTranslations('Navigation');
  const profile = useAuthMe();
  const destinations = availableAdminDestinations(profile.data?.permissions);
  return (
    <>
      <PageHeader title={t('admin')} />
      <SetupChecklist />
      {profile.isPending ? <Feedback className="mt-4">{t('loading')}</Feedback>
        : profile.isError ? <Feedback className="mt-4" tone="error">{t('profileError')}</Feedback>
        : destinations.length ? (
          <ul className="ruled-list mt-5">
            {destinations.map(({ key, href }) => (
              <li key={key}><Link className="ledger-link" href={href}>{t(key)}</Link></li>
            ))}
          </ul>
        ) : <Feedback className="mt-4" tone="empty">{t('noAdmin')}</Feedback>}
    </>
  );
}
