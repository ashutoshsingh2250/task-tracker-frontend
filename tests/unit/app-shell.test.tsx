import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, expect, it, vi } from 'vitest';
import { AppShell } from '../../components/app-shell';
import { Button } from '../../components/button';
import { Feedback } from '../../components/page-surface';
import { SignOutProvider } from '../../components/sign-out-context';
import en from '../../messages/en.json';

const { profile } = vi.hoisted(() => ({ profile: { name: 'Asha', email: 'asha@example.test', tenantName: 'Northwind Works', permissions: [] as string[], grants: [] as Array<{ scope: string; permissions: string[] }>, mfaEnabled: true } }));
vi.mock('../../components/use-auth-me', () => ({ useAuthMe: () => ({ data: profile }) }));
vi.mock('next/navigation', () => ({ usePathname: () => '/admin/audit', useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('../../i18n/locale-action', () => ({ setLocalePreference: vi.fn() }));

afterEach(() => {
  cleanup();
  profile.permissions = [];
  profile.grants = [];
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

function shell() {
  const signOut = vi.fn();
  render(<NextIntlClientProvider locale="en" messages={en}><SignOutProvider state={{ signOut, isPending: false }}>
    <AppShell><h1>Audit log</h1></AppShell>
  </SignOutProvider></NextIntlClientProvider>);
  return signOut;
}

it('marks active desktop and mobile sections and provides a skip link', async () => {
  profile.permissions = ['audit:read'];
  shell();
  const rail = screen.getByRole('navigation', { name: 'Primary navigation' });
  expect(within(rail).getByRole('link', { name: 'Admin' })).toHaveAttribute('aria-current', 'page');
  expect(screen.queryByText('Task Tracker')).not.toBeInTheDocument();
  expect(within(screen.getByRole('banner')).getByRole('link', { name: 'Northwind Works' })).toHaveAttribute('href', '/today');
  await userEvent.setup().click(screen.getByRole('button', { name: 'Open navigation' }));
  const drawer = screen.getByRole('dialog', { name: 'Primary navigation' });
  expect(within(drawer).getByRole('link', { name: 'Northwind Works' })).toHaveAttribute('href', '/today');
  expect(within(drawer).getByRole('link', { name: 'Admin' })).toHaveAttribute('aria-current', 'page');
  expect(within(drawer).getByRole('link', { name: 'More' })).toHaveAttribute('href', '/more');
  expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#workspace-content');
});

it('hides the admin destination without an admin permission and places one sign-out control in the header', async () => {
  profile.permissions = ['tasks:write'];
  const signOut = shell();
  const user = userEvent.setup();
  expect(screen.queryByRole('link', { name: 'Admin' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Asha' }));
  expect(screen.getByRole('dialog', { name: 'Account' })).toBeVisible();
  expect(screen.getByText('asha@example.test')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Language' })).toBeVisible();
  expect(within(screen.getByRole('dialog', { name: 'Account' })).queryByRole('button', { name: 'Dark theme' })).toBeNull();
  const button = screen.getByRole('button', { name: 'Sign out' });
  expect(within(screen.getByRole('banner')).getByRole('button', { name: 'Sign out' })).toBe(button);
  await user.click(button);
  expect(signOut).toHaveBeenCalledOnce();
});

it('persists theme selection and keeps color state across shell mounts', async () => {
  shell();
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Dark theme' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Dark theme' })).toHaveAttribute('aria-pressed', 'true'));
  expect(localStorage.getItem('task-tracker-theme')).toBe('dark');
  cleanup();
  shell();
  expect(screen.getByRole('button', { name: 'Dark theme' })).toHaveAttribute('aria-pressed', 'true');
  await user.click(screen.getByRole('button', { name: 'Dark theme' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Dark theme' })).toHaveAttribute('aria-pressed', 'false'));
  expect(localStorage.getItem('task-tracker-theme')).toBe('light');
});

it('keeps Team off a self-only attendance grant and shows it for a wider grant', () => {
  profile.grants = [{ scope: 'SELF', permissions: ['attendance:read'] }];
  shell();
  const [rail] = screen.getAllByRole('navigation', { name: 'Primary navigation' });
  expect(within(rail).queryByRole('link', { name: 'Team' })).toBeNull();
  cleanup();
  profile.grants = [{ scope: 'TENANT', permissions: ['attendance:read'] }];
  shell();
  const [nextRail] = screen.getAllByRole('navigation', { name: 'Primary navigation' });
  expect(within(nextRail).getByRole('link', { name: 'Team' })).toBeInTheDocument();
});

it('filters destinations from the keyboard and clears the search with Escape', async () => {
  profile.permissions = ['audit:read'];
  localStorage.setItem('task-tracker-rail', 'full');
  shell();
  const user = userEvent.setup();
  const [rail] = screen.getAllByRole('navigation', { name: 'Primary navigation' });
  const search = within(rail).getByRole('textbox', { name: 'Find a destination' });
  expect(search).toHaveClass('text-ink');
  expect(within(screen.getByRole('complementary')).getByText('Northwind Works')).toBeVisible();
  await user.type(search, 'adm');
  expect(within(rail).queryByRole('link', { name: 'Today' })).toBeNull();
  await user.keyboard('{ArrowDown}');
  expect(within(rail).getByRole('link', { name: 'Admin' })).toHaveFocus();
  await user.keyboard('{Escape}');
  expect(within(rail).getByRole('link', { name: 'Today' })).toBeInTheDocument();
});

it('opens language choices from the aligned header control', async () => {
  shell();
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Language' }));
  expect(screen.getByRole('dialog', { name: 'Language' })).toBeVisible();
  expect(screen.getByRole('group', { name: 'Language' })).toHaveTextContent('EnglishHindi');
});

it('persists the rail width and closes the tablet drawer with Escape', async () => {
  localStorage.setItem('task-tracker-rail', 'full');
  shell();
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Collapse navigation' }));
  expect(localStorage.getItem('task-tracker-rail')).toBe('compact');
  expect(screen.getByRole('button', { name: 'Expand navigation' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Open navigation' }));
  expect(screen.getByRole('dialog', { name: 'Primary navigation' })).toBeInTheDocument();
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog', { name: 'Primary navigation' })).toBeNull();
});

it('preserves disabled actions and exposes feedback through live regions', async () => {
  const submit = vi.fn();
  render(<><Button disabled onClick={submit}>Save</Button><Feedback tone="error">Try again</Feedback><Feedback tone="empty">No results</Feedback></>);
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(submit).not.toHaveBeenCalled();
  expect(screen.getByRole('alert')).toHaveTextContent('Try again');
  expect(screen.getByRole('status')).toHaveTextContent('No results');
});
