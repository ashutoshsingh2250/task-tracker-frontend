import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { AuthenticatedSession } from '../../../../components/authenticated-session';
import { RolesAdminScreen } from '../../../../components/workspaces/roles-admin-screen';

export const instant = false;

export default async function RolesAdminPage() {
  const t = await getTranslations('RolesAdmin');
  return (
    <Suspense fallback={<main className="min-h-dvh bg-paper p-6 text-sm text-ink-muted">{t('loading')}</main>}>
      <AuthenticatedSession>
        <main className="min-h-dvh bg-paper text-ink">
          <RolesAdminScreen />
        </main>
      </AuthenticatedSession>
    </Suspense>
  );
}
