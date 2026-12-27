import { cleanup, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { OrgAdminScreen } from '../../features/org/org-admin-screen';
import en from '../../messages/en.json';

afterEach(cleanup);
const fetchMock = vi.fn<typeof fetch>();
vi.stubGlobal('fetch', fetchMock);
const orgTree = { legalEntities: [{ id: 'ent-1', name: 'North Group', sites: [{ id: 'site-1', name: 'North Site', timezone: 'Asia/Kolkata' }] }], sites: [], departments: [{ id: 'dept-1', name: 'Operations', departments: [], teams: [] }], teams: [] };
const page = { items: [], nextCursor: null };
function renderScreen() { const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); return render(<NextIntlClientProvider locale="en" messages={en}><QueryClientProvider client={client}><OrgAdminScreen /></QueryClientProvider></NextIntlClientProvider>); }
function response(body: unknown, status = 200) { return Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': status === 200 ? 'application/json' : 'application/problem+json' } })); }
function handler(input: RequestInfo | URL, init?: RequestInit) {
  const url = new URL(String(input), 'http://localhost');
  if (url.pathname === '/api/v1/org-tree') return response(orgTree);
  if (url.pathname === '/api/v1/admin/tenant-settings') return response({ id: 'tenant-1', name: 'Acme Manufacturing', slug: 'acme', timezone: 'Asia/Kolkata', locale: 'en', branding: {}, passwordPolicy: {}, sessionPolicy: {} });
  if (url.pathname === '/api/v1/legal-entities' && init?.method === 'POST') return response({ id: 'ent-2', name: JSON.parse(String(init.body)).name, createdAt: '', updatedAt: '' }, 201);
  if (url.pathname === '/api/v1/legal-entities') return response({ items: [{ id: 'ent-1', name: 'North Group', createdAt: '', updatedAt: '' }], nextCursor: null });
  if (url.pathname === '/api/v1/sites') return response(page);
  if (url.pathname === '/api/v1/departments') return response({ items: [{ id: 'dept-1', name: 'Operations', parentId: null, createdAt: '', updatedAt: '' }], nextCursor: null });
  if (url.pathname === '/api/v1/teams') return response(page);
  if (url.pathname === '/api/v1/users/directory') return response(page);
  return response({ title: 'Not found' }, 404);
}

describe('OrgAdminScreen', () => {
  beforeEach(() => { fetchMock.mockReset(); fetchMock.mockImplementation(handler); });
  it('shows the workspace settings link on the organization page', async () => {
    renderScreen();
    expect(await screen.findByRole('link', { name: 'Back to Admin' })).toHaveAttribute('href', '/admin');
  });
  it('shows the org tree and management sections', async () => {
    renderScreen();
    expect(await screen.findByText(/Acme Manufacturing/)).toBeVisible();
    expect(await screen.findByRole('button', { name: /North Group/ })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Add legal entity' })).toBeVisible();
  });
  it('creates a legal entity and refreshes lists', async () => {
    const user = userEvent.setup(); renderScreen();
    await user.click(await screen.findByRole('button', { name: 'Add legal entity' }));
    await user.type(screen.getByLabelText('Name'), 'South Group');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/v1/legal-entities', expect.objectContaining({ method: 'POST' })));
    expect(await screen.findByRole('status')).toHaveTextContent('Organization unit saved.');
    expect(screen.getByLabelText('Name')).toHaveValue('South Group');
  });
  it('shows a safe message for a duplicate name', async () => {
    fetchMock.mockImplementation((input, init) => {
      const url = new URL(String(input), 'http://localhost');
      if (url.pathname === '/api/v1/legal-entities' && init?.method === 'POST') return response({ type: 'urn:task-tracker:problem:org-name-taken', title: 'Conflict' }, 409);
      return handler(input, init);
    });
    const user = userEvent.setup(); renderScreen();
    await user.click(await screen.findByRole('button', { name: 'Add legal entity' }));
    await user.type(screen.getByLabelText('Name'), 'North Group');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Another unit under the same parent already uses this name.');
    expect(screen.getByLabelText('Name')).toHaveValue('North Group');
  });
  it('shows dependency blockers from a failed deactivation', async () => {
    fetchMock.mockImplementation((input, init) => {
      const url = new URL(String(input), 'http://localhost');
      if (url.pathname === '/api/v1/legal-entities/ent-1' && init?.method === 'DELETE') return response({ type: 'urn:task-tracker:problem:org-unit-in-use', title: 'In use', blockers: [{ kind: 'sites', count: 2 }] }, 409);
      return handler(input, init);
    });
    const user = userEvent.setup(); renderScreen();
    await user.click(await screen.findByRole('button', { name: /North Group/ }));
    await user.click(screen.getByRole('button', { name: 'Deactivate' }));
    expect(await screen.findByRole('dialog')).toHaveTextContent('2 sites');
  });
  it('keeps a locked site timezone and explains the server refusal', async () => {
    fetchMock.mockImplementation((input, init) => {
      const url = new URL(String(input), 'http://localhost');
      if (url.pathname === '/api/v1/sites/site-1' && init?.method === 'PATCH') return response({ type: 'urn:task-tracker:problem:site-timezone-locked', title: 'Locked' }, 409);
      if (url.pathname === '/api/v1/sites') return response({ items: [{ id: 'site-1', name: 'North Site', legalEntityId: 'ent-1', address: null, timezone: 'Asia/Kolkata', createdAt: '', updatedAt: '' }], nextCursor: null });
      return handler(input, init);
    });
    const user = userEvent.setup(); renderScreen();
    await user.click(await screen.findByRole('button', { name: /North Site/ }));
    const timezone = screen.getByLabelText('Timezone');
    expect(timezone).toHaveValue('Asia/Kolkata');
    await user.selectOptions(timezone, 'UTC');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The timezone cannot change after attendance has been recorded at this site.');
    expect(timezone).toHaveValue('UTC');
  });
});
