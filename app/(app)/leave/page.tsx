import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { LeaveScreen } from '../../../components/workspaces/leave-screen';

export const instant = false;

export default async function LeavePage() {
  const t = await getTranslations('Leave');
  return <Suspense fallback={<p role="status" className="text-sm text-ink-muted">{t('loading')}</p>}><LeaveScreen /></Suspense>;
}
