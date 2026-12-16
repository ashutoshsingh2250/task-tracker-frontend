import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { NotificationsScreen } from '../../../features/notifications/notifications-screen';

export const instant = false;

export default async function NotificationsPage() {
  const t = await getTranslations('Notifications');
  return <Suspense fallback={<p role="status" className="text-sm text-ink-muted">{t('loading')}</p>}><NotificationsScreen /></Suspense>;
}
