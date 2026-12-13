import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { AuthenticatedSession } from '../../../../components/authenticated-session';
import { OrgAdminScreen } from '../../../../features/org/org-admin-screen';

export const instant = false;

export default async function OrgAdminPage() {
  const t = await getTranslations('OrgAdmin');
  return (
    <Suspense fallback={<main className="min-h-dvh bg-paper p-6 text-sm text-ink-muted">{t('loading')}</main>}>
      <AuthenticatedSession>
        <main className="min-h-dvh bg-paper text-ink">
          <OrgAdminScreen />
        </main>
      </AuthenticatedSession>
    </Suspense>
  );
}
