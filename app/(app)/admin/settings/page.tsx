import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { AuthenticatedSession } from '../../../../components/authenticated-session';
import { AdminConfigScreen } from '../../../../features/org/admin-config-screen';

export const instant = false;

export default async function AdminConfigPage() {
  const t = await getTranslations('AdminConfig');
  return <Suspense fallback={<main className="min-h-dvh bg-paper p-6 text-sm text-ink-muted">{t('loading')}</main>}><AuthenticatedSession><main className="min-h-dvh bg-paper text-ink"><AdminConfigScreen /></main></AuthenticatedSession></Suspense>;
}
