import { cleanup, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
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
  return render(<NextIntlClientProvider locale="en" messages={en}><ConsentForm /></NextIntlClientProvider>);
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
});
