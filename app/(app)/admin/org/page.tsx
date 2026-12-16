import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { OrgAdminScreen } from '../../../../features/org/org-admin-screen';

export const instant = false;

export default async function OrgAdminPage() {
  const t = await getTranslations('OrgAdmin');
  return (
    <Suspense fallback={<p role="status" className="text-sm text-ink-muted">{t('loading')}</p>}>
      <OrgAdminScreen />
    </Suspense>
  );
}
