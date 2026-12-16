import { cleanup, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TaskWorkspace } from '../../components/task-workspace';
import en from '../../messages/en.json';

afterEach(cleanup);
const fetchMock = vi.fn<typeof fetch>();
vi.stubGlobal('fetch', fetchMock);

const profile = { userId: 'user-1', tenantId: 'tenant-1', name: 'Asha', email: 'asha@example.test', mfaEnabled: false, permissions: [] as string[], grants: [] };
const task = {
  id: 'task-1', title: 'Inspect the packing line before the evening shipment leaves the north bay', status: { id: 'status-todo', name: 'To do', category: 'TODO' },
  priority: 'HIGH', assigneeId: null, creatorId: 'user-1', parentId: null, startAt: null, dueAt: '2026-12-14T10:00:00.000Z', completedAt: null,
  recurrenceRule: null, recurrenceTimeZone: null, recurrenceSourceId: null, recurrenceDate: null, overdue: true, version: 1, archivedAt: null,
  createdAt: '2026-12-14T08:00:00.000Z', updatedAt: '2026-12-14T08:00:00.000Z', description: null, subtaskCount: 0, openSubtaskCount: 0, watching: false,
};

function response(data: unknown) {
  return Promise.resolve(new Response(JSON.stringify(data), { status: 200, headers: { 'content-type': 'application/json' } }));
}

function renderList() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<NextIntlClientProvider locale="en" messages={en}><QueryClientProvider client={client}><TaskWorkspace /></QueryClientProvider></NextIntlClientProvider>);
}

describe('TaskWorkspace list', () => {
  beforeEach(() => fetchMock.mockReset());

  it('separates an empty workspace from a search with no matches and offers creation only with tasks:write', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((input) => {
      const url = String(input);
      if (url.includes('/auth/me')) return response(profile);
      if (url.includes('/tasks/board')) return response({ columns: [] });
      return response({ items: [], nextCursor: null });
    });
    renderList();
    expect(await screen.findByText('No tasks yet.')).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Create task' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
    await user.type(screen.getByRole('searchbox', { name: 'Search tasks' }), 'packing');
    expect(await screen.findByText('No tasks match these filters.')).toBeVisible();
    await user.click(screen.getAllByRole('button', { name: 'Clear filters' })[0]!);
    expect(await screen.findByText('No tasks yet.')).toBeVisible();
  });

  it('shows a wrapped title with status, priority text, and an overdue mark', async () => {
    fetchMock.mockImplementation((input) => {
      const url = String(input);
      if (url.includes('/auth/me')) return response({ ...profile, permissions: ['tasks:write'] });
      if (url.includes('/tasks/board')) return response({ columns: [] });
      return response({ items: [task], nextCursor: 'cursor-2' });
    });
    renderList();
    const title = await screen.findByRole('link', { name: task.title });
    expect(title).toHaveClass('break-words');
    expect(title).toHaveAttribute('href', '/tasks/task-1');
    const list = screen.getByRole('list');
    expect(list).toHaveTextContent('To do');
    expect(list).toHaveTextContent('High');
    expect(list).toHaveTextContent('Overdue');
    expect(screen.getByRole('link', { name: 'Create task' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Load more tasks' })).toBeVisible();
  });
});
