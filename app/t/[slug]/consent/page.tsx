import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { AuthFrame } from '../../../../components/auth-frame';
import { ConsentForm } from '../../../../features/auth/components/consent-form';

export const instant = false;

export default async function ConsentPage({ params }: PageProps<'/t/[slug]/consent'>) {
  const { slug } = await params;
  const t = await getTranslations('Consent');
  return (
    <AuthFrame slug={slug}>
      <Suspense fallback={<p className="text-sm text-ink-muted">{t('loading')}</p>}>
        <ConsentForm />
      </Suspense>
    </AuthFrame>
  );
}
