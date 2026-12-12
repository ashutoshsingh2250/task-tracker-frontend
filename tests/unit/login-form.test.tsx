import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { LoginForm } from '../../features/auth/components/login-form';
import en from '../../messages/en.json';

afterEach(cleanup);

const push = vi.fn();
const searchParams = vi.fn(() => new URLSearchParams());
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }), useSearchParams: () => searchParams() }));

const fetchMock = vi.fn<typeof fetch>();
vi.stubGlobal('fetch', fetchMock);

function renderLoginForm() {
  return render(
    <NextIntlClientProvider locale="en" messages={en}>
      <LoginForm tenantSlug="acme" />
    </NextIntlClientProvider>,
  );
}

describe('LoginForm', () => {
  beforeEach(() => {
    push.mockReset();
    fetchMock.mockReset();
    searchParams.mockReturnValue(new URLSearchParams());
  });

  it('requires the identifier and password before sending a request', async () => {
    const user = userEvent.setup();
    renderLoginForm();
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findAllByText('This field is required.')).toHaveLength(2);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows and hides the password when requested', async () => {
    const user = userEvent.setup();
    renderLoginForm();
    const password = screen.getByLabelText('Password');
    expect(password).toHaveAttribute('type', 'password');

    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(password).toHaveAttribute('type', 'text');

    await user.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(password).toHaveAttribute('type', 'password');
  });

  it('sends valid credentials and routes to MFA when required', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ mfaRequired: true }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }));
    renderLoginForm();
    await user.type(screen.getByLabelText('Email or phone'), 'worker@example.com');
    await user.type(screen.getByLabelText('Password'), 'correct horse battery staple');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(fetchMock).toHaveBeenCalledWith('/api/v1/auth/login', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ tenantSlug: 'acme', identifier: 'worker@example.com', password: 'correct horse battery staple' }),
    }));
    expect(push).toHaveBeenCalledWith('/t/acme/login/mfa?returnTo=%2F');
  });

  it('sends a validated return destination through the MFA step', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ mfaRequired: true }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }));
    render(<NextIntlClientProvider locale="en" messages={en}><LoginForm tenantSlug="acme" /></NextIntlClientProvider>);
    await user.type(screen.getByLabelText('Email or phone'), 'worker@example.com');
    await user.type(screen.getByLabelText('Password'), 'correct horse battery staple');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(push).toHaveBeenCalledWith('/t/acme/login/mfa?returnTo=%2F');
  });

  it('preserves the current tenant consent destination through pending MFA', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ mfaRequired: true }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }));
    searchParams.mockReturnValue(new URLSearchParams('returnTo=%2Ft%2Facme%2Fconsent'));
    renderLoginForm();
    await user.type(screen.getByLabelText('Email or phone'), 'worker@example.com');
    await user.type(screen.getByLabelText('Password'), 'correct horse battery staple');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(push).toHaveBeenCalledWith('/t/acme/login/mfa?returnTo=%2Ft%2Facme%2Fconsent');
  });

  it('uses a generic error message for rejected credentials', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ detail: 'Account does not exist' }), {
      status: 401,
      headers: { 'content-type': 'application/problem+json' },
    }));
    renderLoginForm();
    await user.type(screen.getByLabelText('Email or phone'), 'unknown@example.com');
    await user.type(screen.getByLabelText('Password'), 'incorrect password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Sign-in details were not accepted. Check them and try again.');
    expect(screen.getByRole('alert')).not.toHaveTextContent('Account does not exist');
  });
});
