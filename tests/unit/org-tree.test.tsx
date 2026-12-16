import { cleanup, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { OrgTree } from '../../features/org/org-tree';
import en from '../../messages/en.json';

afterEach(cleanup);
const fetchMock = vi.fn<typeof fetch>();
vi.stubGlobal('fetch', fetchMock);
const orgTree = {
  legalEntities: [{ id: 'entity-1', name: 'North Group', sites: [{ id: 'site-1', name: 'North Site', timezone: 'Asia/Kolkata' }] }],
  sites: [{ id: 'site-3', name: 'South Site', timezone: 'UTC' }],
  departments: [{ id: 'dept-1', name: 'Operations', departments: [{ id: 'dept-2', name: 'Packing', departments: [], teams: [{ id: 'team-1', name: 'Morning Crew', managerId: null }] }], teams: [] }],
  teams: [{ id: 'team-2', name: 'Floaters', managerId: null }],
};
function renderTree() { const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); return render(<NextIntlClientProvider locale="en" messages={en}><QueryClientProvider client={client}><OrgTree /></QueryClientProvider></NextIntlClientProvider>); }
function response(data: unknown, status = 200) { return Promise.resolve(new Response(JSON.stringify(data), { status, headers: { 'content-type': status === 200 ? 'application/json' : 'application/problem+json' } })); }

describe('OrgTree', () => {
  beforeEach(() => fetchMock.mockReset());
  it('loads and renders nested and unparented units', async () => {
    fetchMock.mockImplementation(() => response(orgTree));
    renderTree();
    expect(await screen.findByText('North Group')).toBeVisible();
    expect(screen.getByText('North Site')).toBeVisible();
    expect(screen.getByText('South Site')).toBeVisible();
    expect(screen.getByText('Operations')).toBeVisible();
    expect(screen.getByText('Packing')).toBeVisible();
    expect(screen.getByText('Morning Crew')).toBeVisible();
    expect(screen.getByText('Floaters')).toBeVisible();
  });
  it('renders a safe request error', async () => {
    fetchMock.mockImplementation(() => response({ title: 'Service unavailable' }, 503));
    renderTree();
    expect(await screen.findByRole('alert')).toHaveTextContent('The request could not be completed. Check your connection and try again.');
  });
  it('expands and collapses accessible tree nodes', async () => {
    fetchMock.mockImplementation(() => response(orgTree));
    const user = userEvent.setup();
    renderTree();
    await screen.findByText('North Group');
    const summary = screen.getByText('North Group').closest('summary');
    if (!summary) throw new Error('missing summary');
    await user.click(summary);
    expect(screen.queryByText('North Site')).not.toBeInTheDocument();
    await user.click(summary);
    expect(await screen.findByText('North Site')).toBeVisible();
  });
});
