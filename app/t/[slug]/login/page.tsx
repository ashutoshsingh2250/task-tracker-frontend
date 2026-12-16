import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { AuthFrame } from '../../../../components/auth-frame';
import { LoginForm } from '../../../../features/auth/components/login-form';

export const instant = false;

export default async function LoginPage({ params }: PageProps<'/t/[slug]/login'>) {
  const { slug } = await params;
  const auth = await getTranslations('Auth');

  return (
    <AuthFrame slug={slug}>
      <Suspense fallback={<p className="text-sm text-ink-muted">{auth('formLoading')}</p>}>
        <LoginForm tenantSlug={slug} />
      </Suspense>
    </AuthFrame>
  );
}
