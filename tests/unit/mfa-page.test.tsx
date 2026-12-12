import { cleanup, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MfaVerificationForm } from '../../features/auth/components/mfa-verification-form';
import en from '../../messages/en.json';

afterEach(cleanup);

const push = vi.fn();
const replace = vi.fn();
const searchParams = vi.fn(() => new URLSearchParams('returnTo=%2Fattendance%3Ffrom%3Dtoday'));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace }), useParams: () => ({ slug: 'acme' }), useSearchParams: () => searchParams() }));

const fetchMock = vi.fn<typeof fetch>();
vi.stubGlobal('fetch', fetchMock);

function renderMfa() {
  return render(<NextIntlClientProvider locale="en" messages={en}><MfaVerificationForm /></NextIntlClientProvider>);
}

describe('MfaPage', () => {
  beforeEach(() => {
    push.mockReset();
    replace.mockReset();
    searchParams.mockReturnValue(new URLSearchParams('returnTo=%2Fattendance%3Ffrom%3Dtoday'));
  });

  it('verifies using an authenticator code', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    render(<NextIntlClientProvider locale="en" messages={en}><MfaVerificationForm /></NextIntlClientProvider>);
    await user.type(screen.getByLabelText('Verification code'), '123456');
    await user.click(screen.getByRole('button', { name: 'Verify and continue' }));
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/auth/mfa/verify', expect.objectContaining({ body: JSON.stringify({ code: '123456' }) }));
    expect(replace).toHaveBeenCalledWith('/attendance?from=today');
  });

  it('returns to a safe internal destination after MFA succeeds', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    render(<NextIntlClientProvider locale="en" messages={en}><MfaVerificationForm /></NextIntlClientProvider>);
    await user.type(screen.getByLabelText('Verification code'), '123456');
    await user.click(screen.getByRole('button', { name: 'Verify and continue' }));
    expect(replace).toHaveBeenCalledWith('/attendance?from=today');
  });

  it('returns to the current tenant consent route after verification', async () => {
    const user = userEvent.setup();
    searchParams.mockReturnValue(new URLSearchParams('returnTo=%2Ft%2Facme%2Fconsent'));
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    renderMfa();
    await user.type(screen.getByLabelText('Verification code'), '123456');
    await user.click(screen.getByRole('button', { name: 'Verify and continue' }));
    expect(replace).toHaveBeenCalledWith('/t/acme/consent');
  });

  it('supports a single recovery-code field and keeps failure generic', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ detail: 'Secret backend detail' }), {
      status: 400,
      headers: { 'content-type': 'application/problem+json' },
    }));
    renderMfa();
    await user.click(screen.getByRole('button', { name: 'Use a recovery code' }));
    await user.type(screen.getByLabelText('Recovery code'), 'ABCD-EFGH');
    await user.click(screen.getByRole('button', { name: 'Verify and continue' }));
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/auth/mfa/verify', expect.objectContaining({ body: JSON.stringify({ recoveryCode: 'ABCD-EFGH' }) }));
    expect(await screen.findByRole('alert')).toHaveTextContent('That verification code was not accepted. Check the code and try again.');
    expect(screen.getByRole('alert')).not.toHaveTextContent('Secret backend detail');
  });

  it('shows rate-limit guidance for verification attempts', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ title: 'Too many requests' }), {
      status: 429,
      headers: { 'content-type': 'application/problem+json' },
    }));
    renderMfa();
    await user.type(screen.getByLabelText('Verification code'), '123456');
    await user.click(screen.getByRole('button', { name: 'Verify and continue' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many verification attempts. Wait before trying again.');
  });

  it('logs out of an MFA-pending session', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    renderMfa();
    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/auth/logout', expect.objectContaining({ method: 'POST' }));
    expect(replace).toHaveBeenCalledWith('/t/acme/login');
  });
});
