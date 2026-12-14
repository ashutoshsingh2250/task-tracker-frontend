import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { AuthenticatedSession } from '../../../components/authenticated-session';
import { NotificationsScreen } from '../../../features/notifications/notifications-screen';

export const instant = false;

export default async function NotificationsPage() {
  const t = await getTranslations('Notifications');
  return <Suspense fallback={<main className="min-h-dvh bg-paper p-6 text-sm text-ink-muted">{t('loading')}</main>}><AuthenticatedSession><main className="min-h-dvh bg-paper text-ink"><NotificationsScreen /></main></AuthenticatedSession></Suspense>;
}
