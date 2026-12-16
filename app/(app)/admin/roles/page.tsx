import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { RolesAdminScreen } from '../../../../components/workspaces/roles-admin-screen';

export const instant = false;

export default async function RolesAdminPage() {
  const t = await getTranslations('RolesAdmin');
  return (
    <Suspense fallback={<p role="status" className="text-sm text-ink-muted">{t('loading')}</p>}>
      <RolesAdminScreen />
    </Suspense>
  );
}
