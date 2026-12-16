'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';

type SignOutState = {
  signOut: () => void;
  isPending: boolean;
};

const SignOutContext = createContext<SignOutState | null>(null);

export function SignOutProvider({ state, children }: { state: SignOutState; children: ReactNode }) {
  return <SignOutContext.Provider value={state}>{children}</SignOutContext.Provider>;
}

export function useSignOut(): SignOutState | null {
  return useContext(SignOutContext);
}

/** The shared sign-out control used by the app shell and the workspace pages. */
export function SignOutButton() {
  const state = useSignOut();
  const t = useTranslations('Session');
  if (!state) return null;
  return <button type="button" onClick={state.signOut} disabled={state.isPending} className="shell-action disabled:opacity-55">{state.isPending ? t('signingOut') : t('signOut')}</button>;
}
