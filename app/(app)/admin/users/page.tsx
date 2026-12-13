import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { AuthenticatedSession } from '../../../../components/authenticated-session';
import { UsersAdminScreen } from '../../../../features/users/users-admin-screen';

export const instant = false;

export default async function UsersAdminPage() {
  const t = await getTranslations('UsersAdmin');
  return <Suspense fallback={<main className="min-h-dvh bg-paper p-6 text-sm text-ink-muted">{t('loading')}</main>}><AuthenticatedSession><main className="min-h-dvh bg-paper text-ink"><UsersAdminScreen /></main></AuthenticatedSession></Suspense>;
}
