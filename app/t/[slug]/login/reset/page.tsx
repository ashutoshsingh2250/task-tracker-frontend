import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { PasswordResetForm } from '../../../../../features/auth/components/password-reset-form';

export const instant = false;

export default async function PasswordResetPage({ params }: PageProps<'/t/[slug]/login/reset'>) {
  const { slug } = await params;
  const t = await getTranslations('PasswordReset');
  return <Suspense fallback={<main className="grid min-h-dvh place-items-center bg-paper p-4 text-sm text-ink-muted">{t('loading')}</main>}><PasswordResetForm tenantSlug={slug} /></Suspense>;
}
