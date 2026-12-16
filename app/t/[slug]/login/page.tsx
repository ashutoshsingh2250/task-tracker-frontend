import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { BrandMark } from '../../../../components/brand-mark';
import { LocaleSwitch } from '../../../../components/locale-switch';
import { LoginForm } from '../../../../features/auth/components/login-form';

export const instant = false;

function ShiftLine() {
  return (
    <svg viewBox="0 0 360 96" className="w-full max-w-md text-primary" aria-hidden="true">
      <line x1="20" y1="48" x2="340" y2="48" stroke="currentColor" strokeWidth="2" />
      <circle cx="48" cy="48" r="8" fill="currentColor" />
      <circle cx="180" cy="48" r="6" fill="none" stroke="currentColor" strokeWidth="2" />
      <circle cx="312" cy="48" r="8" fill="currentColor" />
    </svg>
  );
}

export default async function LoginPage({ params }: PageProps<'/t/[slug]/login'>) {
  const { slug } = await params;
  const app = await getTranslations('App');
  const auth = await getTranslations('Auth');

  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(24rem,0.75fr)]">
      <section className="hidden flex-col justify-between border-e border-rule bg-paper p-10 lg:flex lg:p-14">
        <Link href="/" className="flex w-fit items-center gap-2"><BrandMark size={32} className="text-primary" /><span className="wordmark">{app('name')}</span></Link>
        <ShiftLine />
        <p className="text-sm text-ink-muted"><span className="sr-only">{auth('workspace')}: </span>{slug}</p>
      </section>
      <section className="flex items-center justify-center bg-surface p-5 sm:p-10">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center justify-between gap-3 lg:hidden">
            <Link href="/" className="flex w-fit items-center gap-2"><BrandMark size={24} className="text-primary" /><span className="wordmark">{app('name')}</span></Link>
          </div>
          <p className="mb-4 text-sm font-semibold text-ink lg:hidden"><span className="sr-only">{auth('workspace')}: </span>{slug}</p>
          <LocaleSwitch />
          <Suspense fallback={<p className="text-sm text-ink-muted">{auth('formLoading')}</p>}><LoginForm tenantSlug={slug} /></Suspense>
        </div>
      </section>
    </main>
  );
}
