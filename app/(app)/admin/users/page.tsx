import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { UsersAdminScreen } from '../../../../features/users/users-admin-screen';

export const instant = false;

export default async function UsersAdminPage() {
  const t = await getTranslations('UsersAdmin');
  return <Suspense fallback={<p role="status" className="text-sm text-ink-muted">{t('loading')}</p>}><UsersAdminScreen /></Suspense>;
}
