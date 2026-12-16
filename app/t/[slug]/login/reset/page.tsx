import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { AuthFrame } from '../../../../../components/auth-frame';
import { PasswordResetForm } from '../../../../../features/auth/components/password-reset-form';

export const instant = false;

export default async function PasswordResetPage({ params }: PageProps<'/t/[slug]/login/reset'>) {
  const { slug } = await params;
  const t = await getTranslations('PasswordReset');
  return (
    <AuthFrame slug={slug}>
      <Suspense fallback={<p className="text-sm text-ink-muted">{t('loading')}</p>}>
        <PasswordResetForm tenantSlug={slug} />
      </Suspense>
    </AuthFrame>
  );
}
