import Link from 'next/link';
import { Suspense } from 'react';
import { BrandMark } from '../../../../components/brand-mark';
import { LoginForm } from '../../../../features/auth/components/login-form';

export const instant = false;

export default async function LoginPage({ params }: PageProps<'/t/[slug]/login'>) {
  const { slug } = await params;

  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(24rem,0.75fr)]">
      <section className="flex flex-col justify-between border-e border-rule bg-paper p-6 sm:p-10 lg:p-14">
        <Link href="/" className="flex w-fit items-center gap-2"><BrandMark size={32} className="text-primary" /><span className="wordmark">Task Tracker</span></Link>
        <div className="my-16 max-w-xl">
          <p className="text-sm text-ink-muted">Pune Plant 2, operations</p>
          <h1 className="mt-4 font-display text-4xl font-bold leading-tight tracking-display sm:text-5xl">Keep the shift moving.</h1>
          <p className="mt-5 max-w-[55ch] text-lg leading-7 text-ink-muted">Attendance, tasks, and handovers in one clear workday record.</p>
        </div>
        <p className="text-xs text-ink-muted">Your organization controls access to this workspace.</p>
      </section>
      <section className="flex items-center justify-center bg-surface p-5 sm:p-10">
        <Suspense fallback={<p className="text-sm text-ink-muted">Loading sign-in…</p>}><LoginForm tenantSlug={slug} /></Suspense>
      </section>
    </main>
  );
}
