import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { PasswordResetForm } from '../../features/auth/components/password-reset-form';
import en from '../../messages/en.json';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(),
}));

const fetchMock = vi.fn<typeof fetch>();
vi.stubGlobal('fetch', fetchMock);
afterEach(cleanup);

describe('PasswordResetForm', () => {
  beforeEach(() => {
    push.mockReset();
    fetchMock.mockReset();
  });

  it('shows generic delivery guidance after accepting a reset request', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ accepted: true }), {
      status: 202,
      headers: { 'content-type': 'application/json' },
    }));
    const user = userEvent.setup();
    render(
      <NextIntlClientProvider locale="en" messages={en}>
        <PasswordResetForm tenantSlug="acme" />
      </NextIntlClientProvider>,
    );

    await user.type(screen.getByLabelText('Email or phone'), 'worker@example.com');
    await user.click(screen.getByRole('button', { name: 'Send reset code' }));

    expect(await screen.findByRole('status')).toHaveTextContent('If an account matches, a reset code will be sent.');
    expect(screen.getByLabelText('Reset code')).toBeVisible();
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/auth/password-reset/request', expect.objectContaining({
      body: JSON.stringify({ tenantSlug: 'acme', identifier: 'worker@example.com' }),
    }));
  });

  it('explains when the reset request is rate limited', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ detail: 'Wait a few minutes, then try again.' }), {
      status: 429,
      headers: { 'content-type': 'application/problem+json' },
    }));
    const user = userEvent.setup();
    render(
      <NextIntlClientProvider locale="en" messages={en}>
        <PasswordResetForm tenantSlug="default" />
      </NextIntlClientProvider>,
    );

    await user.type(screen.getByLabelText('Email or phone'), 'admin@default.test');
    await user.click(screen.getByRole('button', { name: 'Send reset code' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Too many reset attempts. Wait a few minutes before trying again.');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows and hides both new-password fields', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 202 }));
    const user = userEvent.setup();
    render(
      <NextIntlClientProvider locale="en" messages={en}>
        <PasswordResetForm tenantSlug="acme" />
      </NextIntlClientProvider>,
    );

    await user.type(screen.getByLabelText('Email or phone'), 'worker@example.com');
    await user.click(screen.getByRole('button', { name: 'Send reset code' }));
    const newPassword = screen.getByLabelText('New password');
    const confirmPassword = screen.getByLabelText('Confirm new password');
    expect(newPassword).toHaveAttribute('type', 'password');
    expect(confirmPassword).toHaveAttribute('type', 'password');

    const showButtons = screen.getAllByRole('button', { name: 'Show password' });
    await user.click(showButtons[0]);
    expect(newPassword).toHaveAttribute('type', 'text');
    expect(confirmPassword).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(confirmPassword).toHaveAttribute('type', 'text');

    await user.click(screen.getAllByRole('button', { name: 'Hide password' })[0]);
    expect(newPassword).toHaveAttribute('type', 'password');
  });

  it('keeps confirmation-only fields out of the backend request and confirms success', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ accepted: true }), {
      status: 202,
      headers: { 'content-type': 'application/json' },
    }));
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    const user = userEvent.setup();
    render(
      <NextIntlClientProvider locale="en" messages={en}>
        <PasswordResetForm tenantSlug="acme" />
      </NextIntlClientProvider>,
    );
    await user.type(screen.getByLabelText('Email or phone'), 'worker@example.com');
    await user.click(screen.getByRole('button', { name: 'Send reset code' }));

    await user.type(screen.getByLabelText('Email or phone'), 'worker@example.com');
    await user.type(screen.getByLabelText('Reset code'), '123456');
    await user.type(screen.getByLabelText('New password'), 'a-secure-new-password');
    await user.type(screen.getByLabelText('Confirm new password'), 'a-secure-new-password');
    await user.click(screen.getByRole('button', { name: 'Save password' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(fetchMock).toHaveBeenLastCalledWith('/api/v1/auth/password-reset/confirm', expect.objectContaining({
      body: JSON.stringify({ tenantSlug: 'acme', identifier: 'worker@example.com', code: '123456', newPassword: 'a-secure-new-password' }),
    }));
    expect(await screen.findByRole('heading', { name: 'Password updated' })).toBeVisible();
    expect(screen.getAllByRole('link', { name: 'Back to sign in' })).toHaveLength(1);
  });
});
