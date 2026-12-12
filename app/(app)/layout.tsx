import { AuthenticatedSession } from '../../components/authenticated-session';

export default function AuthenticatedAppLayout({ children }: LayoutProps<'/'>) {
  return <AuthenticatedSession>{children}</AuthenticatedSession>;
}
