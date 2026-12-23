import { cleanup, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NotificationsScreen } from '../../features/notifications/notifications-screen';
import en from '../../messages/en.json';

const fetchMock = vi.fn<typeof fetch>();
vi.stubGlobal('fetch', fetchMock);
afterEach(cleanup);
function response(body: unknown, status = 200) { return Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })); }
function renderScreen() { const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); return render(<NextIntlClientProvider locale="en" messages={en}><QueryClientProvider client={client}><NotificationsScreen /></QueryClientProvider></NextIntlClientProvider>); }
function handler(input: RequestInfo | URL, init?: RequestInit) { const path = new URL(String(input), 'http://localhost').pathname; if (path === '/api/v1/notifications') return response([{ id: 'n-1', title: 'Task assigned', body: 'Review the task.', createdAt: '2026-12-14T08:00:00Z', readAt: null }]); if (path === '/api/v1/notifications/preferences') return response({ email: true, push: false }); if (path === '/api/v1/notifications/push/config') return response({ enabled: false, publicKey: null }); if (path === '/api/v1/auth/me') return response({ permissions: [] }); if (init?.method === 'PATCH') return response(undefined, 204); return response([]); }

describe('NotificationsScreen', () => {
  beforeEach(() => { fetchMock.mockReset(); fetchMock.mockImplementation(handler); });
  it('loads an unread notification and marks it read', async () => {
    const user = userEvent.setup(); renderScreen();
    expect(await screen.findByText('Task assigned')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Mark as read' }));
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/notifications/n-1/read', expect.objectContaining({ method: 'PATCH' }));
  });
  it('shows channel preferences and unavailable push state', async () => {
    renderScreen();
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Delivery preferences' }));
    expect(await screen.findByRole('checkbox', { name: 'Email notifications' })).toBeChecked();
    expect(screen.getByText('Browser notifications are not available on this device or workspace.')).toBeVisible();
  });
});
