import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { MfaVerificationForm } from '../../../../../features/auth/components/mfa-verification-form';

export const instant = false;

export default async function MfaPage() {
  const t = await getTranslations('Mfa');
  return (
    <Suspense fallback={<main className="grid min-h-dvh place-items-center bg-paper p-4 text-sm text-ink-muted">{t('loading')}</main>}>
      <MfaVerificationForm />
    </Suspense>
  );
}
