import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { TaskStatusesAdminScreen } from '../../../../components/workspaces/task-statuses-admin-screen';

export const instant = false;

export default async function TaskStatusesPage() {
  const t = await getTranslations('TaskStatuses');
  return <Suspense fallback={<p role="status" className="text-sm text-ink-muted">{t('loading')}</p>}><TaskStatusesAdminScreen /></Suspense>;
}
