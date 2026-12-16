'use client';

import { useTranslations } from 'next-intl';
import { availableAdminDestinations } from './app-navigation';
import { ActionLink } from './button';
import { useAuthMe } from './use-auth-me';

export function RolesAdminLink() {
  const t = useTranslations('Navigation');
  const { data } = useAuthMe();
  const destinations = availableAdminDestinations(data?.permissions);
  if (!destinations.length) return null;

  return (
    <div className="mt-6 flex flex-wrap gap-3">
      {destinations.map(({ key, href }) => <ActionLink key={key} href={href}>{t(key)}</ActionLink>)}
    </div>
  );
}
