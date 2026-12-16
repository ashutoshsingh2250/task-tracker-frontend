import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { MfaEnrollmentForm } from '../../../../features/auth/components/mfa-enrollment-form';

export const instant = false;

export default async function MfaEnrollmentPage() {
  const t = await getTranslations('Mfa');
  return (
    <div className="max-w-xl">
      <Suspense fallback={<p className="text-sm text-ink-muted">{t('enrollmentLoading')}</p>}>
        <MfaEnrollmentForm />
      </Suspense>
    </div>
  );
}
