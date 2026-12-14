import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { AuthenticatedSession } from '../../../../components/authenticated-session';
import { AuditScreen } from '../../../../components/workspaces/audit-screen';

export const instant = false;

export default async function AuditPage() {
  const t = await getTranslations('Audit');
  return <Suspense fallback={<main className="min-h-dvh bg-paper p-6 text-sm text-ink-muted">{t('loading')}</main>}><AuthenticatedSession><AuditScreen /></AuthenticatedSession></Suspense>;
}
