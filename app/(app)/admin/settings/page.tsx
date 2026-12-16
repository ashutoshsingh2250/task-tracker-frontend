import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { AdminConfigScreen } from '../../../../features/org/admin-config-screen';

export const instant = false;

export default async function AdminConfigPage() {
  const t = await getTranslations('AdminConfig');
  return <Suspense fallback={<p role="status" className="text-sm text-ink-muted">{t('loading')}</p>}><AdminConfigScreen /></Suspense>;
}
