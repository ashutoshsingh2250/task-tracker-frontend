import { Suspense } from 'react';
import { TaskPopupProvider } from '../../components/task-popup';
import { AppShell } from '../../components/app-shell';
import { AuthenticatedSession } from '../../components/authenticated-session';

export default function AuthenticatedAppLayout({ children }: LayoutProps<'/'>) {
  return <Suspense><AuthenticatedSession><AppShell><TaskPopupProvider>{children}</TaskPopupProvider></AppShell></AuthenticatedSession></Suspense>;
}
