import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { AuthenticatedSession } from '../components/authenticated-session';
import { MfaManagementLink } from '../components/mfa-management-link';
import { RolesAdminLink } from '../components/roles-admin-link';

export const instant = false;

export default async function HomePage() {
  const t = await getTranslations('Session');

  return (
    <Suspense fallback={<main className="min-h-dvh bg-paper p-6 text-sm text-ink-muted">{t('checking')}</main>}>
      <AuthenticatedSession>
        <main className="min-h-dvh bg-paper p-6 text-ink">
          <h1 className="font-display text-title font-bold">{t('homeTitle')}</h1>
          <p className="mt-3 text-sm text-ink-muted">{t('homeBody')}</p>
          <MfaManagementLink />
          <RolesAdminLink />
        </main>
      </AuthenticatedSession>
    </Suspense>
  );
}
