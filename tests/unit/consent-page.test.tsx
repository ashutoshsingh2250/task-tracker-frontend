import { cleanup, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import en from '../../messages/en.json';
import { ConsentForm } from '../../features/auth/components/consent-form';

afterEach(cleanup);

const push = vi.fn();
const replace = vi.fn();
const pathname = vi.fn(() => '/t/acme/consent');
const searchParams = vi.fn(() => new URLSearchParams());
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace }), usePathname: () => pathname(), useSearchParams: () => searchParams() }));

const fetchMock = vi.fn<typeof fetch>();
vi.stubGlobal('fetch', fetchMock);

function renderConsent() {
  const queryClient = new QueryClient();
  const view = render(<NextIntlClientProvider locale="en" messages={en}><QueryClientProvider client={queryClient}><ConsentForm /></QueryClientProvider></NextIntlClientProvider>);
  return { ...view, queryClient };
}

describe('ConsentPage', () => {
  beforeEach(() => {
    push.mockReset();
    replace.mockReset();
    fetchMock.mockReset();
    pathname.mockReturnValue('/t/acme/consent');
    searchParams.mockReturnValue(new URLSearchParams());
  });

  it('requires explicit acceptance before recording consent', async () => {
    const user = userEvent.setup();
    renderConsent();
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Accept the consent notice to continue.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('records the consent version and navigates after success', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    searchParams.mockReturnValue(new URLSearchParams('returnTo=%2Ft%2Facme%2Fconsent'));
    renderConsent();
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/auth/consent', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ consentVersion: 'phase1-attendance-1' }),
    }));
    expect(replace).toHaveBeenCalledWith('/');
  });

  it('returns a first-time employee to the requested page and updates session consent', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    pathname.mockReturnValue('/consent');
    searchParams.mockReturnValue(new URLSearchParams('returnTo=%2Ftoday'));
    const { queryClient } = renderConsent();
    queryClient.setQueryData(['auth', 'session'], { userId: 'user-1', tenantId: 'tenant-1', sessionId: 'session-1', hasAttendanceConsent: false });

    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/today'));
    expect(queryClient.getQueryData(['auth', 'session'])).toMatchObject({ hasAttendanceConsent: true });
  });
});
