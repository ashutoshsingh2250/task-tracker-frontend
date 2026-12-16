'use client';

import { useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';
import { isDarkTheme, setDarkTheme, subscribeTheme } from '../lib/theme';

const lightOnServer = () => false;

export function ThemeToggle() {
  const t = useTranslations('Navigation');
  const dark = useSyncExternalStore(subscribeTheme, isDarkTheme, lightOnServer);

  return (
    <button type="button" aria-pressed={dark} onClick={() => setDarkTheme(!dark)} className="shell-action">
      {t('darkTheme')}
    </button>
  );
}
