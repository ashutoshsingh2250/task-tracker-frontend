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

const { profile } = vi.hoisted(() => ({ profile: { name: 'Asha', permissions: [] as string[], mfaEnabled: true } }));
vi.mock('../../components/use-auth-me', () => ({ useAuthMe: () => ({ data: profile }) }));
vi.mock('next/navigation', () => ({ usePathname: () => '/admin/audit' }));

afterEach(() => {
  cleanup();
  profile.permissions = [];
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

it('marks active desktop and mobile sections and provides a skip link', () => {
  profile.permissions = ['audit:read'];
  shell();
  const [rail, tabs] = screen.getAllByRole('navigation', { name: 'Primary navigation' });
  expect(within(rail).getByRole('link', { name: 'Admin' })).toHaveAttribute('aria-current', 'page');
  expect(within(tabs).getAllByRole('link').map((link) => link.textContent)).toEqual(['Today', 'Tasks', 'Leave', 'More']);
  expect(within(tabs).getByRole('link', { name: 'More' })).toHaveAttribute('aria-current', 'page');
  expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#workspace-content');
});

it('hides the admin destination without an admin permission and places one sign-out control in the header', async () => {
  profile.permissions = ['tasks:write'];
  const signOut = shell();
  expect(screen.queryByRole('link', { name: 'Admin' })).toBeNull();
  const button = screen.getByRole('button', { name: 'Sign out' });
  expect(within(screen.getByRole('banner')).getByRole('button', { name: 'Sign out' })).toBe(button);
  await userEvent.click(button);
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

it('preserves disabled actions and exposes feedback through live regions', async () => {
  const submit = vi.fn();
  render(<><Button disabled onClick={submit}>Save</Button><Feedback tone="error">Try again</Feedback><Feedback tone="empty">No results</Feedback></>);
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(submit).not.toHaveBeenCalled();
  expect(screen.getByRole('alert')).toHaveTextContent('Try again');
  expect(screen.getByRole('status')).toHaveTextContent('No results');
});
