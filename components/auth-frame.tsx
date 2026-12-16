import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { BrandMark } from './brand-mark';
import { LocaleSwitch } from './locale-switch';

function ShiftLine() {
  return (
    <svg viewBox="0 0 360 120" className="w-full max-w-md text-navigation-text" aria-hidden="true">
      <line x1="16" y1="60" x2="344" y2="60" stroke="currentColor" strokeWidth="2" />
      <circle cx="52" cy="60" r="8" fill="currentColor" />
      <circle cx="180" cy="60" r="6" fill="none" stroke="currentColor" strokeWidth="2" />
      <circle cx="308" cy="60" r="8" fill="currentColor" />
    </svg>
  );
}

export async function AuthFrame({ slug, children }: { slug: string; children: ReactNode }) {
  const app = await getTranslations('App');
  const auth = await getTranslations('Auth');

  return (
    <main className="grid min-h-dvh lg:grid-cols-[2fr_3fr]">
      <section className="hidden flex-col justify-between bg-navigation p-8 text-navigation-text lg:flex">
        <Link href="/" className="flex w-fit items-center gap-2 text-navigation-text">
          <BrandMark size={32} className="text-navigation-text" />
          <span className="font-display text-[1.375rem] font-bold leading-7">{app('name')}</span>
        </Link>
        <ShiftLine />
        <p className="text-sm"><span className="sr-only">{auth('workspace')}: </span>{slug}</p>
      </section>
      <section className="flex items-center justify-center bg-surface px-4 py-8 lg:px-8">
        <div className="w-full max-w-[400px]">
          <div className="mb-6 lg:hidden">
            <Link href="/" className="flex w-fit items-center gap-2">
              <BrandMark size={24} className="text-primary" />
              <span className="wordmark">{app('name')}</span>
            </Link>
            <p className="mt-4 text-sm font-semibold text-ink"><span className="sr-only">{auth('workspace')}: </span>{slug}</p>
          </div>
          <LocaleSwitch />
          {children}
        </div>
      </section>
    </main>
  );
}
