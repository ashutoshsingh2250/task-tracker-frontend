import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { ShiftsAdminScreen } from '../../../../components/workspaces/shifts-admin-screen';

export const instant = false;

export default async function ShiftsAdminPage() {
  const t = await getTranslations('Shifts');
  return <Suspense fallback={<p role="status" className="text-sm text-ink-muted">{t('loading')}</p>}><ShiftsAdminScreen /></Suspense>;
}
