'use client';

import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { setLocalePreference } from '../i18n/locale-action';

export function LocaleSwitch({ className = 'mb-4 flex gap-2' }: { className?: string }) {
  const t = useTranslations('Navigation');
  const locale = useLocale();
  const router = useRouter();
  async function choose(next: 'en' | 'hi') {
    await setLocalePreference(next);
    router.refresh();
  }
  return (
    <div role="group" aria-label={t('language')} className={className}>
      <button lang="en" type="button" aria-pressed={locale === 'en'} className="min-h-11 rounded-control px-3 text-sm font-semibold" onClick={() => void choose('en')}>{t('english')}</button>
      <button lang="hi" type="button" aria-pressed={locale === 'hi'} className="min-h-11 rounded-control px-3 text-sm font-semibold" onClick={() => void choose('hi')}>{t('hindi')}</button>
    </div>
  );
}
