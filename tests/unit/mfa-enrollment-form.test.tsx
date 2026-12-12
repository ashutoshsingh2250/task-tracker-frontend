import { cleanup, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MfaEnrollmentForm } from '../../features/auth/components/mfa-enrollment-form';
import en from '../../messages/en.json';

afterEach(cleanup);
const fetchMock = vi.fn<typeof fetch>();
vi.stubGlobal('fetch', fetchMock);

function renderEnrollment() {
  return render(<NextIntlClientProvider locale="en" messages={en}><MfaEnrollmentForm /></NextIntlClientProvider>);
}

describe('MfaEnrollmentForm', () => {
  beforeEach(() => fetchMock.mockReset());

  it('starts enrollment, confirms an authenticator code, and shows recovery codes', async () => {
    const user = userEvent.setup();
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ secret: 'BASE32SECRET', otpauthUri: 'otpauth://totp/TaskTracker:test?secret=BASE32SECRET' }), { status: 200, headers: { 'content-type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ recoveryCodes: ['CODE-ONE', 'CODE-TWO'] }), { status: 200, headers: { 'content-type': 'application/json' } }));

    renderEnrollment();
    await user.click(screen.getByRole('button', { name: 'Start setup' }));
    expect(await screen.findByText('BASE32SECRET')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Open authenticator setup' })).toHaveAttribute('href', 'otpauth://totp/TaskTracker:test?secret=BASE32SECRET');
    expect(screen.getByRole('link', { name: 'Open authenticator setup' })).toHaveAttribute('target', '_blank');
    expect(screen.getByText('If no app opens, copy the setup secret below into your authenticator app, then enter its six-digit code.')).toBeVisible();
    await user.type(screen.getByLabelText('Verification code'), '123456');
    await user.click(screen.getByRole('button', { name: 'Confirm and show recovery codes' }));

    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/v1/auth/mfa/enroll', expect.objectContaining({ method: 'POST' }));
    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/v1/auth/mfa/confirm', expect.objectContaining({ body: JSON.stringify({ code: '123456' }) }));
    expect(await screen.findByRole('heading', { name: 'Save your recovery codes' })).toBeVisible();
    expect(screen.getByText('CODE-ONE')).toBeVisible();
    expect(screen.getByText('CODE-TWO')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Continue to the app' })).toHaveAttribute('href', '/');
  });

  it('shows a safe error if enrollment cannot start', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ detail: 'Internal details' }), { status: 409, headers: { 'content-type': 'application/problem+json' } }));
    const user = userEvent.setup();
    renderEnrollment();
    await user.click(screen.getByRole('button', { name: 'Start setup' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('MFA setup could not start. Check whether MFA is already enabled, then try again.');
    expect(screen.getByRole('alert')).not.toHaveTextContent('Internal details');
  });
});
