'use server';

import { cookies } from 'next/headers';
import { locales, type Locale } from './config';

export async function setLocalePreference(locale: Locale) {
  if (!locales.includes(locale)) return;
  const store = await cookies();
  store.set('task-tracker-locale', locale, {
    path: '/',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 365,
    httpOnly: true,
  });
}
