'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { adminDestination, availableAdminDestinations, canViewTeam, matchesDestination, moreDestinations, primaryDestinations } from './app-navigation';
import { BrandMark } from './brand-mark';
import { MfaManagementLink } from './mfa-management-link';
import { SignOutButton } from './sign-out-context';
import { ThemeToggle } from './theme-toggle';
import { useAuthMe } from './use-auth-me';

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const t = useTranslations('Navigation');
  const app = useTranslations('App');
  const { data } = useAuthMe();
  const admin = availableAdminDestinations(data?.permissions).length ? [adminDestination] : [];
  const team = canViewTeam(data?.grants) ? moreDestinations.filter(({ key }) => key === 'team') : [];
  const otherDestinations = moreDestinations.filter(({ key }) => key !== 'team');
  const desktop = [...primaryDestinations, ...team, ...otherDestinations, ...admin];
  const moreActive = [...team, ...otherDestinations, adminDestination, { href: '/more' }, { href: '/security' }]
    .some(({ href }) => matchesDestination(pathname, href));

  return (
    <div className="app-shell min-h-dvh bg-paper text-ink">
      <a href="#workspace-content" className="sr-only z-40 bg-surface px-4 py-3 focus:not-sr-only focus:fixed focus:start-4 focus:top-4">{t('skip')}</a>
      <aside className="fixed inset-y-0 start-0 z-20 hidden w-56 flex-col border-e border-rule bg-surface lg:flex">
        <div className="border-b border-rule px-5 py-3">
          <Link href="/today" className="flex min-h-11 items-center gap-2"><BrandMark size={32} className="text-primary" /><span className="wordmark">{app('name')}</span></Link>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label={t('primary')}>
          <ul className="space-y-1">
            {desktop.map(({ key, href }) => <li key={key}><NavLink href={href} active={matchesDestination(pathname, href)}>{t(key)}</NavLink></li>)}
          </ul>
        </nav>
        <div className="border-t border-rule px-5 py-3"><MfaManagementLink /></div>
      </aside>
      <div className="min-w-0 lg:ps-56">
        <header className="border-b border-rule bg-surface">
          <div className="app-frame flex min-h-16 items-center justify-between gap-2 py-1">
            <div className="flex min-w-0 items-center gap-2">
              <Link href="/today" aria-label={app('name')} className="grid h-11 w-11 shrink-0 place-items-center text-primary lg:hidden"><BrandMark size={24} /></Link>
              <div className="min-w-0">
                <p className="text-meta text-ink-muted">{t('workspace')}</p>
                {data?.name && <p className="break-words text-secondary font-semibold">{data.name}</p>}
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap justify-end gap-x-2">
              <ThemeToggle />
              <SignOutButton />
            </div>
          </div>
        </header>
        <main id="workspace-content" tabIndex={-1} className="app-frame app-content min-w-0 pt-6">{children}</main>
      </div>
      <nav className="app-tabs fixed inset-x-0 bottom-0 z-20 border-t border-rule bg-surface lg:hidden" aria-label={t('primary')}>
        <ul className="grid grid-cols-4">
          {primaryDestinations.map(({ key, href }) => (
            <li key={key}><NavLink href={href} active={matchesDestination(pathname, href)} mobile>{t(key)}</NavLink></li>
          ))}
          <li><NavLink href="/more" active={moreActive} mobile>{t('more')}</NavLink></li>
        </ul>
      </nav>
    </div>
  );
}

function NavLink({ href, active, mobile, children }: { href: string; active: boolean; mobile?: boolean; children: React.ReactNode }) {
  const layout = mobile ? 'min-h-14 justify-center border-t-2 px-1 text-center' : 'min-h-11 border-s-2 px-3';
  const state = active ? 'border-signal bg-paper text-ink' : 'border-transparent text-ink-muted hover:bg-paper hover:text-ink';
  return (
    <Link href={href} aria-current={active ? 'page' : undefined} className={`flex items-center py-2 text-secondary font-semibold focus-visible:outline-offset-[-2px] ${layout} ${state}`}>
      {children}
    </Link>
  );
}
