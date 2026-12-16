import { Suspense } from 'react';
import { AppShell } from '../../components/app-shell';
import { AuthenticatedSession } from '../../components/authenticated-session';

export default function AuthenticatedAppLayout({ children }: LayoutProps<'/'>) {
  return <Suspense><AuthenticatedSession><AppShell>{children}</AppShell></AuthenticatedSession></Suspense>;
}
