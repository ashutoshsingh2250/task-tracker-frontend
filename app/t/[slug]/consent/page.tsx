import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { ConsentForm } from '../../../../features/auth/components/consent-form';

export const instant = false;

export default async function ConsentPage() {
  const t = await getTranslations('Consent');
  return (
    <main className="grid min-h-dvh place-items-center bg-paper p-4">
      <Suspense fallback={<p className="text-sm text-ink-muted">{t('loading')}</p>}>
        <ConsentForm />
      </Suspense>
    </main>
  );
}
