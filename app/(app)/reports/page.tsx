import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { AuthenticatedSession } from '../../../components/authenticated-session';
import { ReportsScreen } from '../../../components/workspaces/reports-screen';

export const instant = false;

export default async function ReportsPage() {
  const t = await getTranslations('Reports');
  return <Suspense fallback={<main className="min-h-dvh bg-paper p-6 text-sm text-ink-muted">{t('loading')}</main>}><AuthenticatedSession><ReportsScreen /></AuthenticatedSession></Suspense>;
}
