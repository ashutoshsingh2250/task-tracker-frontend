'use client';

import { ActionIcon } from './action-icon';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { adminGroups, availableAdminDestinations, type AdminDestinationKey } from './app-navigation';
import { useAuthMe } from './use-auth-me';

export function AdminLocalNav({ current, showSections = true }: { current: AdminDestinationKey; showSections?: boolean }) {
  const t = useTranslations('Navigation');
  const profile = useAuthMe();
  const destinations = availableAdminDestinations(profile.data?.permissions, profile.data?.grants);
  const group = adminGroups.find((item) => item.keys.includes(current));
  const links = group ? destinations.filter((item) => group.keys.includes(item.key)) : [];

  return (
    <>
      <Link href="/admin" className="back-link">
        <ActionIcon name="back" inline />{t('backToAdmin')}
      </Link>
      {showSections && links.length > 1 && (
        <nav aria-label={t('adminSections')} className="view-switch">
          {links.map((item) => {
            const selected = item.key === current;
            return (
              <Link key={item.key} href={item.href} aria-current={selected ? 'page' : undefined}>{t(item.key)}</Link>
            );
          })}
        </nav>
      )}
    </>
  );
}
