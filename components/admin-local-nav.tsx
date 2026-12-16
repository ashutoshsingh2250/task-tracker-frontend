'use client';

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
    <div className="mb-3">
      <Link href="/admin" className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">{t('backToAdmin')}</Link>
      {showSections && links.length > 1 && (
        <nav aria-label={t('adminSections')} className="mt-1 flex gap-2 overflow-x-auto">
          {links.map((item) => {
            const selected = item.key === current;
            return (
              <Link key={item.key} href={item.href} aria-current={selected ? 'page' : undefined} className={`inline-flex min-h-11 shrink-0 items-center border px-3 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal ${selected ? 'border-primary bg-primary text-on-primary' : 'border-rule bg-surface text-ink'}`}>{t(item.key)}</Link>
            );
          })}
        </nav>
      )}
    </div>
  );
}
