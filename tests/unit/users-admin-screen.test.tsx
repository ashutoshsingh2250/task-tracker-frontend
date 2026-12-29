import { cleanup, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { UsersAdminScreen } from '../../features/users/users-admin-screen';
import en from '../../messages/en.json';

afterEach(cleanup);
const fetchMock = vi.fn<typeof fetch>();
vi.stubGlobal('fetch', fetchMock);
const activeUser = { view: 'full', id: 'user-1', name: 'Asha Rao', email: 'asha@example.test', employeeCode: 'EMP-1', status: 'ACTIVE', site: { id: 'site-1', name: 'North Site' }, team: { id: 'team-1', name: 'Morning' }, department: { id: 'dept-1', name: 'Operations' }, manager: null, phone: null, locale: 'en', timezone: null, hasPassword: true, locked: false, mfaEnabled: false };
function renderScreen() { const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); return render(<NextIntlClientProvider locale="en" messages={en}><QueryClientProvider client={client}><UsersAdminScreen /></QueryClientProvider></NextIntlClientProvider>); }
function response(body: unknown, status = 200, contentType = 'application/json') { return Promise.resolve(new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'content-type': contentType } })); }
function handler(input: RequestInfo | URL, init?: RequestInit) {
  const url = new URL(String(input), 'http://localhost');
  const pathname = url.pathname.replace(/\/+$/, '');
  if (pathname === '/api/v1/users' && init?.method === 'POST') return response({ ...activeUser, ...JSON.parse(String(init.body)), id: 'user-2', status: 'INVITED' }, 201);
  if (pathname === '/api/v1/users') return response({ items: [activeUser], nextCursor: null });
  if (pathname === '/api/v1/org-tree') return response({ legalEntities: [], sites: [{ id: 'site-1', name: 'North Site', timezone: 'Asia/Kolkata' }], departments: [{ id: 'dept-1', name: 'Operations', departments: [], teams: [{ id: 'team-1', name: 'Morning', managerId: null }] }], teams: [] });
  if (pathname === '/api/v1/users/import/template') return response('email,name,employeeCode,phone,site,department,team,manager,locale,timezone', 200, 'text/csv; charset=utf-8');
  if (pathname === '/api/v1/users/import/dry-run') return response({ planId: 'plan-1', planExpiresAt: '2026-12-14T00:00:00Z', fileSha256: 'abc', rowCount: 1, errors: [], plan: [{ row: 2, email: 'new@example.test', name: 'New User', site: null, department: null, team: null, manager: null }] });
  if (pathname === '/api/v1/users/import/apply') return response({ planId: 'plan-1', createdCount: 1, userIds: ['user-2'] }, 201);
  if (pathname === '/api/v1/users/import/error-report') return response('row,errors\\n2,Invalid email', 200, 'text/csv; charset=utf-8');
  return response({ title: 'Not found' }, 404, 'application/problem+json');
}

describe('UsersAdminScreen', () => {
  beforeEach(() => { fetchMock.mockReset(); fetchMock.mockImplementation(handler); });

  it('lists people, searches, and invites with organization-backed placement options', async () => {
    const user = userEvent.setup(); renderScreen();
    expect(await screen.findByText('Asha Rao')).toBeVisible();
    await user.type(screen.getByLabelText('Search by name, employee code, or email'), 'Asha');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('q=Asha'), expect.anything()));
    await user.click(screen.getByRole('button', { name: 'Invite person' }));
    expect(await screen.findByRole('option', { name: 'North Site' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Morning' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('Name'), 'New User');
    await user.type(screen.getByLabelText('Email'), 'new@example.test');
    await user.selectOptions(screen.getByLabelText('Site ID'), 'site-1');
    expect(screen.getByRole('combobox', { name: 'Timezone' })).toHaveValue('Asia/Kolkata');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/v1/users', expect.objectContaining({ method: 'POST', body: expect.stringContaining('site-1') })));
    expect(await screen.findByRole('status')).toHaveTextContent('Invitation sent. The person was added.');
  });

  it('keeps an existing manager during pagination, excludes self and allows clearing the assignment', async () => {
    const user = userEvent.setup();
    let patch: Record<string, unknown> | undefined;
    const person = { ...activeUser, manager: { id: 'lead', name: 'Team Lead' } };
    fetchMock.mockImplementation(async (input, init) => {
      const url = new URL(String(input), 'http://localhost');
      if (init?.method === 'PATCH') {
        patch = JSON.parse(String(init.body));
        return response(activeUser);
      }
      if (url.pathname === '/api/v1/users') {
        if (!url.searchParams.has('status')) return response({ items: [person], nextCursor: null });
        if (!url.searchParams.has('cursor')) return response({ items: [activeUser], nextCursor: 'second' });
        return response({ items: [{ ...activeUser, id: 'lead', name: 'Team Lead', employeeCode: 'M2' }], nextCursor: null });
      }
      return handler(input, init);
    });
    renderScreen();
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const select = screen.getByRole('combobox', { name: 'Manager' });
    expect(select).toHaveDisplayValue('Team Lead');
    await user.click(await screen.findByRole('button', { name: 'Load more managers' }));
    expect(await screen.findByRole('option', { name: 'Team Lead (M2)' })).toBeInTheDocument();
    expect(select).toHaveValue('lead');
    expect(screen.queryByRole('option', { name: /Asha Rao/ })).not.toBeInTheDocument();
    await user.selectOptions(select, '');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(patch).toHaveProperty('managerId', null));
  });

  it('edits profiles without clearing unchanged organization placement', async () => {
    const user = userEvent.setup();
    let updateBody: Record<string, unknown> | undefined;
    fetchMock.mockImplementation(async (input, init) => {
      const url = new URL(String(input), 'http://localhost');
      const pathname = url.pathname.replace(/\/+$/, '');
      if (pathname === '/api/v1/users/user-1' && init?.method === 'PATCH') { updateBody = JSON.parse(String(init.body)); return response({ ...activeUser, ...updateBody }); }
      return handler(input, init);
    });
    renderScreen();
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    expect(await screen.findByRole('option', { name: 'North Site' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Timezone' })).toHaveValue('');
    await user.clear(screen.getByLabelText('Name'));
    await user.type(screen.getByLabelText('Name'), 'Asha Updated');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(updateBody).toMatchObject({ name: 'Asha Updated' }));
    expect(updateBody).not.toHaveProperty('siteId');
    expect(updateBody).not.toHaveProperty('departmentId');
    expect(updateBody).not.toHaveProperty('managerId');
    expect(updateBody).not.toHaveProperty('teamId');
  });

  it('shows CSV row errors, blocks apply, and downloads the backend error report', async () => {
    const user = userEvent.setup();
    let reportRequests = 0;
    fetchMock.mockImplementation(async (input, init) => {
      const url = new URL(String(input), 'http://localhost');
      const pathname = url.pathname.replace(/\/+$/, '');
      if (pathname === '/api/v1/users/import/dry-run') return response({ planId: null, planExpiresAt: null, fileSha256: 'abc', rowCount: 1, errors: [{ row: 2, column: 'email', message: 'Email is invalid' }], plan: [] });
      if (pathname === '/api/v1/users/import/error-report') { reportRequests += 1; return response('row,errors\\n2,Invalid email', 200, 'text/csv; charset=utf-8'); }
      return handler(input, init);
    });
    renderScreen();
    await user.upload(screen.getByLabelText('CSV file'), new File(['email,name\nbad,New User'], 'people.csv', { type: 'text/csv' }));
    await user.click(screen.getByRole('button', { name: 'Validate CSV' }));
    expect(screen.getByRole('listitem')).toHaveTextContent('Email is invalid');
    expect(screen.getByText('Fix the listed rows and validate the file again before applying. No invitations were sent.')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Apply import' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Download error report' }));
    await waitFor(() => expect(reportRequests).toBe(1));
    expect(screen.getByRole('alert')).toHaveTextContent('The error report is ready to download.');
  });

  it('validates CSV before enabling the all-or-nothing apply action', async () => {
    const user = userEvent.setup(); renderScreen();
    const file = new File(['email,name\nnew@example.test,New User'], 'people.csv', { type: 'text/csv' });
    await user.upload(screen.getByLabelText('CSV file'), file);
    await user.click(screen.getByRole('button', { name: 'Validate CSV' }));
    expect(await screen.findByText('All 1 rows are valid. Applying will invite every person in this file.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Apply import' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/v1/users/import/apply', expect.objectContaining({ method: 'POST' })));
    expect(await screen.findByRole('status')).toHaveTextContent('1 people added and invited.');
  });
});
