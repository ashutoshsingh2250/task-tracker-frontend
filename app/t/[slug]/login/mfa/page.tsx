import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { AuthFrame } from '../../../../../components/auth-frame';
import { MfaVerificationForm } from '../../../../../features/auth/components/mfa-verification-form';

export const instant = false;

export default async function MfaPage({ params }: PageProps<'/t/[slug]/login/mfa'>) {
  const { slug } = await params;
  const t = await getTranslations('Mfa');
  return (
    <AuthFrame slug={slug}>
      <Suspense fallback={<p className="text-sm text-ink-muted">{t('loading')}</p>}>
        <MfaVerificationForm />
      </Suspense>
    </AuthFrame>
  );
}
