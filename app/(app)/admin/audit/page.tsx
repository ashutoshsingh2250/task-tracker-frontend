import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { AuditScreen } from '../../../../components/workspaces/audit-screen';

export const instant = false;

export default async function AuditPage() {
  const t = await getTranslations('Audit');
  return <Suspense fallback={<p role="status" className="text-sm text-ink-muted">{t('loading')}</p>}><AuditScreen /></Suspense>;
}
