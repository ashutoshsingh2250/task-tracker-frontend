import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { HolidaysAdminScreen } from '../../../../components/workspaces/holidays-admin-screen';

export const instant = false;

export default async function HolidaysAdminPage() {
  const t = await getTranslations('Holidays');
  return <Suspense fallback={<p role="status" className="text-sm text-ink-muted">{t('loading')}</p>}><HolidaysAdminScreen /></Suspense>;
}
