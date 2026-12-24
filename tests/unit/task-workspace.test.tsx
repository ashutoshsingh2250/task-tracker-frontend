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

  it('groups by series across pages, keeps same-title tasks separate and opens each occurrence', async () => {
    const user = userEvent.setup();
    const master = { ...task, title: 'Inspection', recurrenceRule: 'FREQ=WEEKLY;BYDAY=MO,WE,FR' };
    const child = { ...task, title: 'Inspection', id: 'second', recurrenceSourceId: master.id, overdue: false, dueAt: '2026-12-16T10:00:00Z' };
    fetchMock.mockImplementation((input) => {
      const url = String(input);
      if (url.includes('/auth/me')) return response(profile);
      if (url.includes('/tasks/board')) return response({ columns: [] });
      if (url.includes('cursor=page2')) return response({ items: [master], nextCursor: null });
      return response({ items: [child, { ...task, id: 'other', title: 'Inspection' }], nextCursor: 'page2' });
    });
    renderList();
    await user.click(await screen.findByRole('button', { name: 'Load more tasks' }));
    const summary = await screen.findByText(/Every week, Mon, Wed, Fri, 2 occurrences/);
    expect(summary.closest('summary')).toHaveTextContent(/Next due .*16/);
    expect(summary.closest('details')).not.toHaveAttribute('open');
    expect(screen.getByText('Inspection', { selector: 'strong' })).toBeVisible();
    await user.click(summary);
    expect(summary.closest('details')).toHaveAttribute('open');
    const links = screen.getAllByRole('link', { name: 'Inspection' });
    expect(screen.getAllByRole('link', { name: 'Open task in full page' }).map((link) => link.getAttribute('href')))
      .toEqual(['/tasks/task-1', '/tasks/second', '/tasks/other']);
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/tasks/task-1', '/tasks/second', '/tasks/other']);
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

  it('keeps inactive statuses off the board and shows an empty live column', async () => {
    fetchMock.mockImplementation((input) => {
      const url = String(input);
      if (url.includes('/auth/me')) return response(profile);
      if (url.includes('/tasks/board')) return response({ columns: [
        { status: { id: 'live', name: 'Quality review', category: 'REVIEW', position: 0, active: true, createdAt: '', updatedAt: '' }, items: [], nextCursor: null },
        { status: { id: 'retired', name: 'Retired', category: 'DONE', position: 1, active: false, createdAt: '', updatedAt: '' }, items: [], nextCursor: null },
      ] });
      return response({ items: [], nextCursor: null });
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<NextIntlClientProvider locale="en" messages={en}><QueryClientProvider client={client}><TaskWorkspace initialView="board" /></QueryClientProvider></NextIntlClientProvider>);
    expect(await screen.findByRole('region', { name: /Quality review/ })).toBeVisible();
    expect(screen.getByText('No tasks in this column.')).toBeVisible();
    expect(screen.queryByText('Retired')).not.toBeInTheDocument();
  });

  it('adds paged deadlines to the month and filters the agenda by day', async () => {
    const user = userEvent.setup();
    const now = new Date();
    const due = (day: number) => new Date(now.getFullYear(), now.getMonth(), day, 12).toISOString();
    fetchMock.mockImplementation((input) => {
      const url = String(input);
      if (url.includes('/auth/me')) return response(profile);
      if (url.includes('/tasks/board')) return response({ columns: [] });
      if (url.includes('cursor=second')) return response({ items: [{ ...task, id: 'two', title: 'Second delivery', dueAt: due(8) }], nextCursor: null });
      return response({ items: [{ ...task, dueAt: due(5) }], nextCursor: 'second' });
    });
    renderList();
    await user.click(screen.getByRole('button', { name: 'Calendar' }));
    await user.click(await screen.findByRole('button', { name: 'Load more tasks' }));
    expect(await screen.findByText('Second delivery')).toBeVisible();
    await user.click(screen.getAllByRole('button', { name: /1 task$/ })[0]);
    expect(screen.queryByText('Second delivery')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'All dates' }));
    expect(screen.getByText('Second delivery')).toBeVisible();
  });

  it('labels the calendar month in the app locale and keeps an undated group', async () => {
    fetchMock.mockImplementation((input) => {
      const url = String(input);
      if (url.includes('/auth/me')) return response(profile);
      if (url.includes('/tasks/board')) return response({ columns: [] });
      return response({ items: [{ ...task, dueAt: null, overdue: false }], nextCursor: null });
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<NextIntlClientProvider locale="en" messages={en}><QueryClientProvider client={client}><TaskWorkspace initialView="calendar" /></QueryClientProvider></NextIntlClientProvider>);
    expect(await screen.findByRole('heading', { name: 'No due date' })).toBeVisible();
    expect(screen.getByRole('heading', { name: /2026/ })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Next month' })).toBeVisible();
  });
});
