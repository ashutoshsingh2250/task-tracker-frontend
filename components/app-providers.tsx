import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { AppQueryProvider } from '../lib/query/app-query-provider';

type AppProvidersProps = {
  children: ReactNode;
  locale: string;
  messages: Record<string, unknown>;
};

export function AppProviders({ children, locale, messages }: AppProvidersProps) {
  return (
    <NextIntlClientProvider locale={locale} messages={messages}>
      <AppQueryProvider>{children}</AppQueryProvider>
    </NextIntlClientProvider>
  );
}
