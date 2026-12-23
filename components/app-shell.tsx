'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { ChevronDown, Languages, UserRound } from 'lucide-react';
import { breadcrumbFor, matchesDestination, shellGroups } from './app-navigation';
import { BrandMark } from './brand-mark';
import { LocaleSwitch } from './locale-switch';
import { iconSize, iconStrokeWidth, navigationIcons } from './icons';
import { MfaManagementLink } from './mfa-management-link';
import { Drawer } from './overlay';
import { SignOutButton } from './sign-out-context';
import { ThemeToggle } from './theme-toggle';
import { useAuthMe } from './use-auth-me';
import { getRailMode, getServerRailMode, setRailMode, subscribeRail, type RailMode } from '../lib/rail';

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const t = useTranslations('Navigation');
  const tasks = useTranslations('Tasks');
  const app = useTranslations('App');
  const { data } = useAuthMe();
  const mode = useSyncExternalStore(subscribeRail, getRailMode, getServerRailMode);
  const [drawer, setDrawer] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [languageOpen, setLanguageOpen] = useState(false);
  const groups = shellGroups(data?.permissions, data?.grants);
  const moreActive = groups.flatMap((group) => group.items).some(({ href }) => matchesDestination(pathname, href) && href !== '/today' && href !== '/tasks' && href !== '/leave')
    || matchesDestination(pathname, '/more')
    || matchesDestination(pathname, '/security');
  const permitted = new Set(groups.flatMap((group) => group.items.map((item) => item.href)));
  const crumb = breadcrumbFor(pathname);
  // Task views already provide view switching or a return action.
  const taskView = /^\/tasks\/[^/]+$/.test(pathname);
  const visibleCrumb = !taskView && crumb && permitted.has(crumb.parent.href) ? crumb : null;
  const railWidth = mode === 'full' ? 'w-[248px]' : 'w-[72px]';
  const railPad = mode === 'full' ? 'min-[1024px]:ps-[248px]' : 'min-[1024px]:ps-[72px]';

  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const desktop = matchMedia('(min-width: 1024px)');
    const phone = matchMedia('(max-width: 639px)');
    function closeDrawer() {
      if (desktop.matches || phone.matches) setDrawer(false);
    }
    desktop.addEventListener('change', closeDrawer);
    phone.addEventListener('change', closeDrawer);
    return () => {
      desktop.removeEventListener('change', closeDrawer);
      phone.removeEventListener('change', closeDrawer);
    };
  }, []);

  return (
    <div data-day={pathname === '/today'} className="app-shell flex h-dvh flex-col overflow-hidden bg-paper text-ink">
      <a href="#workspace-content" className="sr-only z-40 bg-surface px-4 py-3 focus:not-sr-only focus:fixed focus:start-4 focus:top-4">{t('skip')}</a>
      <aside className={`fixed inset-y-0 start-0 z-20 hidden flex-col overflow-hidden bg-navigation text-navigation-text min-[1024px]:flex ${railWidth}`}>
        <div className="flex h-16 items-center justify-between gap-0 px-1">
          <Link href="/today" className={`flex min-h-11 min-w-0 items-center text-navigation-text ${mode === 'compact' ? '' : 'gap-2'}`}>
            <BrandMark size={mode === 'compact' ? 24 : 32} />
            <span className={mode === 'compact' ? 'sr-only' : 'font-display text-[1.375rem] leading-7 font-bold'}>{app('name')}</span>
          </Link>
          <RailToggle mode={mode} />
        </div>
        <DestinationNav idPrefix="rail" groups={groups} pathname={pathname} compact={mode === 'compact'} tone="rail" />
      </aside>
      <div className={`flex min-h-0 min-w-0 flex-1 flex-col ${railPad}`}>
        <header className="shrink-0 border-b border-rule bg-navigation text-navigation-text">
          <div className="workspace-bar app-frame flex h-16 items-center gap-3">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <Link href="/today" aria-label={app('name')} className="grid h-11 w-11 shrink-0 place-items-center text-primary min-[1024px]:hidden"><BrandMark size={24} /><span className="day-brand">{app('name')}</span></Link>
              <p data-tenant title={data?.tenantName} className="truncate text-sm font-semibold text-navigation-text">{data?.tenantName || app('name')}</p>
              <button type="button" className="ms-auto hidden h-11 shrink-0 items-center rounded-control px-3 text-sm font-semibold min-[640px]:inline-flex min-[1024px]:hidden" onClick={() => setDrawer(true)}>{t('openNavigation')}</button>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <LanguageMenu open={languageOpen} onOpenChange={(open) => { setLanguageOpen(open); if (open) setAccountOpen(false); }} />
              <ThemeToggle />
              <Link href="/notifications" aria-label={t('notifications')} title={t('notifications')} className="grid h-11 w-11 place-items-center rounded-control text-ink hover:bg-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"><DestinationIcon name="notifications" /></Link>
              <AccountMenu name={data?.name} email={data?.email} open={accountOpen} onOpenChange={(open) => { setAccountOpen(open); if (open) setLanguageOpen(false); }} />
            </div>
          </div>
        </header>
        <main id="workspace-content" tabIndex={-1} className="app-frame app-content min-h-0 min-w-0 flex-1 overflow-auto pt-6">
          {visibleCrumb && <ShellBreadcrumb parentHref={visibleCrumb.parent.href} parentLabel={t(visibleCrumb.parent.key)} current={visibleCrumb.current ? (visibleCrumb.current.namespace === 'Tasks' ? tasks(visibleCrumb.current.key) : t(visibleCrumb.current.key)) : undefined} />}
          {children}
        </main>
      </div>
      <nav className="app-tabs handoff-tabs z-20 flex shrink-0 border-t border-rule bg-surface min-[640px]:hidden" aria-label={t('primary')}>
        <ul className="grid min-h-14 w-full grid-cols-4">
          {groups[0]?.items.filter((item) => item.href !== '/timesheets').map((item) => (
            <li key={item.href}><PhoneLink href={item.href} active={matchesDestination(pathname, item.href)} icon={item.key}>{t(item.key)}</PhoneLink></li>
          ))}
          <li><PhoneLink href="/more" active={moreActive || pathname === '/more'} icon="more">{t('more')}</PhoneLink></li>
        </ul>
      </nav>
      {drawer && (
        <Drawer titleId="shell-drawer-title" onClose={() => setDrawer(false)} backdropClassName="min-[1024px]:hidden max-[639px]:hidden">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 id="shell-drawer-title" className="font-display text-section font-semibold">{t('primary')}</h2>
            <button type="button" className="inline-flex h-11 items-center rounded-control px-3 text-sm font-semibold" onClick={() => setDrawer(false)}>{t('closeNavigation')}</button>
          </div>
          <DestinationNav idPrefix="drawer" groups={groups} pathname={pathname} compact={false} tone="surface" />
        </Drawer>
      )}
    </div>
  );
}

function AccountMenu({ name, email, open, onOpenChange }: { name?: string; email?: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useTranslations('Navigation');
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onOpenChange(false);
    }
    function onPointer(event: PointerEvent) {
      if (event.target instanceof Node && menuRef.current?.contains(event.target)) return;
      onOpenChange(false);
    }
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open, onOpenChange]);

  return (
    <div ref={menuRef} className="relative">
      <button type="button" aria-label={name || t('account')} aria-expanded={open} aria-haspopup="dialog" onClick={() => onOpenChange(!open)} className="inline-flex h-11 max-w-44 items-center gap-2 rounded-control px-2 text-sm font-semibold hover:bg-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
        <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary-subtle text-xs font-bold text-primary">{name?.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toLocaleUpperCase() || <UserRound size={16} />}</span>
        <span className="hidden max-w-24 truncate sm:inline">{name || t('account')}</span>
        <ChevronDown aria-hidden="true" size={16} className="hidden shrink-0 sm:block" />
      </button>
      {open && (
        <div role="dialog" aria-label={t('account')} className="absolute end-0 top-full z-30 mt-2 grid w-72 gap-1 rounded-panel border border-rule bg-surface p-2 shadow-lg">
          <div className="flex min-w-0 items-center gap-3 px-2 py-3">
            <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary-subtle text-sm font-bold text-primary">{name?.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toLocaleUpperCase() || <UserRound size={18} />}</span>
            <div className="min-w-0"><p className="truncate text-sm font-semibold text-ink">{name || t('account')}</p>{email && <p className="truncate text-xs text-ink-muted">{email}</p>}</div>
          </div>
          <div className="border-t border-rule pt-1"><MfaManagementLink /><SignOutButton /></div>
        </div>
      )}
    </div>
  );
}

function LanguageMenu({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useTranslations('Navigation');
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) { if (event.key === 'Escape') onOpenChange(false); }
    function onPointer(event: PointerEvent) { if (event.target instanceof Node && ref.current?.contains(event.target)) return; onOpenChange(false); }
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onPointer); };
  }, [open, onOpenChange]);
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-label={t('language')} aria-expanded={open} aria-haspopup="dialog" title={t('language')} onClick={() => onOpenChange(!open)} className="grid h-11 w-11 place-items-center rounded-control text-ink hover:bg-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"><Languages aria-hidden="true" size={20} strokeWidth={1.75} /></button>
      {open && <div role="dialog" aria-label={t('language')} className="absolute end-0 top-full z-30 mt-2 w-48 rounded-panel border border-rule bg-surface p-2 shadow-lg"><LocaleSwitch className="grid gap-1" /></div>}
    </div>
  );
}

function RailToggle({ mode }: { mode: RailMode }) {
  const t = useTranslations('Navigation');
  const compact = mode === 'compact';
  const Icon = navigationIcons[compact ? 'railExpand' : 'railCollapse'];
  return (
    <button type="button" aria-label={t(compact ? 'expandNavigation' : 'collapseNavigation')} title={t(compact ? 'expandNavigation' : 'collapseNavigation')} aria-pressed={!compact} onClick={() => setRailMode(compact ? 'full' : 'compact')} className={`grid shrink-0 place-items-center text-navigation-text hover:bg-navigation-selected focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${compact ? 'h-10 w-10' : 'h-11 w-11'}`}>
      <Icon aria-hidden="true" size={iconSize.navigation} strokeWidth={iconStrokeWidth} />
    </button>
  );
}

function DestinationNav({ idPrefix, groups, pathname, compact, tone }: { idPrefix: string; groups: ReturnType<typeof shellGroups>; pathname: string; compact: boolean; tone: 'rail' | 'surface' }) {
  const t = useTranslations('Navigation');
  const [query, setQuery] = useState('');
  const needle = query.trim().toLocaleLowerCase();
  const visible = groups.map((group) => ({
    ...group,
    items: group.items.filter((item) => !needle || t(item.key).toLocaleLowerCase().includes(needle)),
  })).filter((group) => group.items.length);

  return (
    <nav
      className="flex-1 overflow-y-auto px-3 py-2"
      aria-label={t('primary')}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && query) {
          event.preventDefault();
          event.stopPropagation();
          setQuery('');
        }
      }}
    >
      <label className={compact ? 'sr-only' : `block text-meta font-semibold ${tone === 'rail' ? 'text-navigation-text' : 'text-ink'}`}>
        {t('findDestination')}
        <input
          placeholder={t('findDestination')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              event.currentTarget.closest('nav')?.querySelector('a')?.focus();
            }
          }}
          className={compact ? 'sr-only' : 'form-control mt-2 w-full font-normal text-ink placeholder:text-ink-muted'}
        />
      </label>
      {visible.length === 0 && <p role="status" className="px-2 py-3 text-sm">{t('noMatches')}</p>}
      {visible.map((group) => (
        <section key={group.key} aria-labelledby={`${idPrefix}-${group.key}`} className="mt-3">
          <h2 id={`${idPrefix}-${group.key}`} className={compact ? 'sr-only' : `px-2 text-meta font-semibold ${tone === 'rail' ? 'text-navigation-text' : 'text-ink-muted'}`}>{t(group.key)}</h2>
          <ul className="mt-1 space-y-1">
            {group.items.map((item) => {
              const active = matchesDestination(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link href={item.href} aria-current={active ? 'page' : undefined} className={`flex min-h-11 w-full items-center gap-3 rounded-control px-2 text-sm font-semibold ${tone === 'rail' ? `text-navigation-text ${active ? 'bg-navigation-selected' : 'hover:bg-navigation-selected'}` : `text-ink ${active ? 'bg-primary-subtle' : 'hover:bg-paper'}`} ${compact ? 'justify-center' : ''}`}>
                    {active && <span aria-hidden="true" className="h-4 w-1 shrink-0 bg-current min-[1024px]:hidden" />}
                    <DestinationIcon name={item.key} />
                    <span className={compact ? 'sr-only' : 'truncate'}>{t(item.key)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </nav>
  );
}

function PhoneLink({ href, active, icon, children }: { href: string; active: boolean; icon: string; children: ReactNode }) {
  return (
    <Link href={href} aria-current={active ? 'page' : undefined} className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-center text-meta font-semibold ${active ? 'text-ink' : 'text-ink-muted'}`}>
      {active && <span aria-hidden="true" className="absolute top-1 h-1 w-4 rounded-full bg-primary" />}
      <DestinationIcon name={icon} />
      {children}
    </Link>
  );
}

function ShellBreadcrumb({ parentHref, parentLabel, current }: { parentHref: string; parentLabel: string; current?: string }) {
  const t = useTranslations('Navigation');
  return (
    <nav aria-label={t('breadcrumb')} className="mb-4">
      <ol className="flex flex-wrap items-center gap-2 text-sm">
        <li><Link href={parentHref} className="font-semibold underline underline-offset-4">{parentLabel}</Link></li>
        {current && <li aria-current="page" className="font-semibold text-ink">{current}</li>}
      </ol>
    </nav>
  );
}

function DestinationIcon({ name }: { name: string }) {
  const Icon = navigationIcons[name as keyof typeof navigationIcons];
  if (!Icon) return null;
  return <Icon aria-hidden="true" size={iconSize.navigation} strokeWidth={iconStrokeWidth} className="shrink-0" />;
}
