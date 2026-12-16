import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { ReportsScreen } from '../../../components/workspaces/reports-screen';

export const instant = false;

export default async function ReportsPage() {
  const t = await getTranslations('Reports');
  return <Suspense fallback={<p role="status" className="text-sm text-ink-muted">{t('loading')}</p>}><ReportsScreen /></Suspense>;
}
