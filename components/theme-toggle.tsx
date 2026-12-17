'use client';

import { useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';
import { Moon, Sun } from 'lucide-react';
import { isDarkTheme, setDarkTheme, subscribeTheme } from '../lib/theme';

const lightOnServer = () => false;

export function ThemeToggle() {
  const t = useTranslations('Navigation');
  const dark = useSyncExternalStore(subscribeTheme, isDarkTheme, lightOnServer);

  return (
    <button type="button" aria-label={t('darkTheme')} title={t('darkTheme')} aria-pressed={dark} onClick={() => setDarkTheme(!dark)} className="grid h-11 w-11 place-items-center rounded-control text-ink hover:bg-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
      {dark ? <Sun aria-hidden="true" size={20} strokeWidth={1.75} /> : <Moon aria-hidden="true" size={20} strokeWidth={1.75} />}
    </button>
  );
}
