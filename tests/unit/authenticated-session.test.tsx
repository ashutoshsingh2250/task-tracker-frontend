import { cleanup, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppQueryProvider } from '../../lib/query/app-query-provider';
import { AuthenticatedSession } from '../../components/authenticated-session';
import { SignOutButton } from '../../components/sign-out-context';
import { MfaManagementLink } from '../../components/mfa-management-link';
import en from '../../messages/en.json';

afterEach(cleanup);

const replace = vi.fn();
const refresh = vi.fn();
const pathname = vi.fn(() => '/');
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace, refresh }), usePathname: () => pathname() }));

const fetchMock = vi.fn<typeof fetch>();
vi.stubGlobal('fetch', fetchMock);

function renderProtected() {
  return render(<NextIntlClientProvider locale="en" messages={en}><AppQueryProvider><AuthenticatedSession><div>Protected workspace</div><MfaManagementLink /><SignOutButton /></AuthenticatedSession></AppQueryProvider></NextIntlClientProvider>);
}

describe('AuthenticatedSession', () => {
  beforeEach(() => {
    replace.mockReset();
    refresh.mockReset();
    fetchMock.mockReset();
    pathname.mockReturnValue('/');
  });

  it('validates the session with the backend and renders protected content', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ userId: 'user-1', tenantId: 'tenant-1', sessionId: 'session-1', hasAttendanceConsent: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ mfaEnabled: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }));
    renderProtected();
    expect(await screen.findByText('Protected workspace')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/auth/session', expect.objectContaining({ credentials: 'include', cache: 'no-store' }));
  });

  it('does not render protected content after the backend rejects the session', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ detail: 'secret internal detail' }), {
      status: 401,
      headers: { 'content-type': 'application/problem+json' },
    }));
    renderProtected();
    expect(await screen.findByRole('alert')).toHaveTextContent('Your session has ended. Sign in to continue.');
    expect(screen.queryByText('Protected workspace')).not.toBeInTheDocument();
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/t/default/login?returnTo=%2F'));
  });

  it('routes a new employee to consent before rendering protected pages', async () => {
    pathname.mockReturnValue('/today');
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ userId: 'user-1', tenantId: 'tenant-1', sessionId: 'session-1', hasAttendanceConsent: false }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }));
    renderProtected();
    expect(await screen.findByText('Opening the attendance consent notice…')).toBeInTheDocument();
    expect(screen.queryByText('Protected workspace')).not.toBeInTheDocument();
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/consent?returnTo=%2Ftoday'));
  });

  it('routes MFA-pending sessions back to tenant-scoped verification before rendering content', async () => {
    pathname.mockReturnValue('/t/acme/attendance');
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ type: 'urn:task-tracker:problem:mfa-required', detail: 'Verify your sign-in' }), {
      status: 403,
      headers: { 'content-type': 'application/problem+json' },
    }));
    renderProtected();
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/t/acme/login/mfa?returnTo=%2Ft%2Facme%2Fattendance'));
    expect(screen.queryByText('Protected workspace')).not.toBeInTheDocument();
  });

  it('treats an already expired session as signed out', async () => {
    const user = userEvent.setup();
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ detail: 'Unauthenticated' }), { status: 401, headers: { 'content-type': 'application/problem+json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ detail: 'Unauthenticated' }), { status: 401, headers: { 'content-type': 'application/problem+json' } }));
    renderProtected();
    await screen.findByText('Your session has ended. Sign in to continue.');
    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/t/default/login?returnTo=%2F'));
    expect(screen.queryByText('The service could not complete sign-out. Try again shortly.')).not.toBeInTheDocument();
  });

  it('shows the MFA setup link only when the signed-in user has not enrolled', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ userId: 'user-1', tenantId: 'tenant-1', sessionId: 'session-1', hasAttendanceConsent: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ mfaEnabled: false }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }));
    renderProtected();
    expect(await screen.findByRole('link', { name: 'Set up multi-factor authentication' })).toHaveAttribute('href', '/security/mfa');
  });

  it('hides the MFA setup link when the signed-in user already enrolled', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ userId: 'user-1', tenantId: 'tenant-1', sessionId: 'session-1', hasAttendanceConsent: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ mfaEnabled: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }));
    renderProtected();
    expect(await screen.findByText('Protected workspace')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Set up multi-factor authentication' })).not.toBeInTheDocument());
  });

  it('calls logout and clears server-state cache on success', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ userId: 'user-1', tenantId: 'tenant-1', sessionId: 'session-1', hasAttendanceConsent: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ mfaEnabled: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    renderProtected();
    await screen.findByText('Protected workspace');
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/t/default/login'));
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/auth/logout', expect.objectContaining({ method: 'POST' }));
  });
});
