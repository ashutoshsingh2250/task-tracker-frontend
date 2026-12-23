import { afterEach, describe, expect, it, vi } from 'vitest';
import { addTaskWatcher, archiveTask, createTaskAttachment, createTaskComment, fetchMyTasks, fetchTask, fetchTaskBoard, fetchTaskBoardColumn, fetchTaskStatuses, taskKeys, fetchTasks, removeTaskWatcher } from '../../features/tasks/api/tasks';

const fetchMock = vi.fn<typeof fetch>();
vi.stubGlobal('fetch', fetchMock);

afterEach(() => {
  fetchMock.mockReset();
});

describe('task API reads', () => {
  it('gives each view and filter a stable, isolated query key', () => {
    expect(taskKeys.list({ q: 'open' })).not.toEqual(taskKeys.list({ q: 'closed' }));
    expect(taskKeys.detail('task-1')).not.toEqual(taskKeys.detail('task-2'));
    expect(taskKeys.board()).not.toEqual(taskKeys.calendar({ dueFrom: '2026-12-01' }));
    expect(taskKeys.boardColumn('todo', { cursor: 'cursor-a', limit: '50' })).not.toEqual(taskKeys.boardColumn('todo', { cursor: 'cursor-b', limit: '50' }));
    expect(taskKeys.activity('task-1')).not.toEqual(taskKeys.watchers('task-1'));
  });

  it('targets the accepted task collaboration and archive endpoints', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 201 }));
    await createTaskComment('task-1', { body: 'Ready for @[abc123]' });
    expect(fetchMock).toHaveBeenLastCalledWith('/api/v1/tasks/task-1/comments', expect.objectContaining({ method: 'POST' }));

    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 201 }));
    await createTaskAttachment('task-1', { fileName: 'photo.jpg', contentType: 'image/jpeg', sizeBytes: 10 });
    expect(fetchMock).toHaveBeenLastCalledWith('/api/v1/tasks/task-1/attachments/url', expect.objectContaining({ method: 'POST' }));

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await addTaskWatcher('task-1', 'user-2');
    expect(fetchMock).toHaveBeenLastCalledWith('/api/v1/tasks/task-1/watchers', expect.objectContaining({ method: 'POST' }));

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await removeTaskWatcher('task-1', 'user-2');
    expect(fetchMock).toHaveBeenLastCalledWith('/api/v1/tasks/task-1/watchers/user-2', expect.objectContaining({ method: 'DELETE' }));

    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 200 }));
    await archiveTask('task-1', 3);
    expect(fetchMock).toHaveBeenLastCalledWith('/api/v1/tasks/task-1?version=3', expect.objectContaining({ method: 'DELETE' }));
  });

  it('uses the mine endpoint and serializes supported filters', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ items: [], nextCursor: null }), { status: 200 }));
    await fetchMyTasks({ dueFrom: '2026-12-14T00:00:00.000Z', limit: '10' });
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/tasks/mine?dueFrom=2026-12-14T00%3A00%3A00.000Z&limit=10', expect.any(Object));
  });

  it('encodes a task id before requesting its detail', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 200 }));
    await fetchTask('task/one');
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/tasks/task%2Fone', expect.any(Object));
  });

  it('loads board columns with cursor filters and active statuses', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ items: [], nextCursor: null }), { status: 200 }));
    await fetchTaskBoardColumn('status-1', { cursor: 'next page', limit: '25', priority: 'HIGH', q: 'safety' });
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/tasks/board/status-1?cursor=next+page&limit=25&priority=HIGH&q=safety', expect.any(Object));

    fetchMock.mockResolvedValueOnce(new Response('[]', { status: 200 }));
    await fetchTaskStatuses();
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/task-statuses', expect.any(Object));
  });

  it('requests the board endpoint with supported filters', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ columns: [] }), { status: 200 }));
    await fetchTaskBoard({ q: 'safety check', limit: '20' });
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/tasks/board?q=safety+check&limit=20', expect.any(Object));
  });
});

describe('fetchTasks', () => {
  it('serializes supported filters and returns generated API data', async () => {
    const page = { items: [], nextCursor: null };
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(page), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }));

    await expect(fetchTasks({ q: 'line 3', limit: '25', overdue: 'false' })).resolves.toEqual(page);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/tasks?q=line+3&limit=25&overdue=false',
      expect.objectContaining({ credentials: 'include', cache: 'no-store' }),
    );
  });

  it('preserves normalized API errors for query consumers', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
      title: 'Forbidden',
      detail: 'Task access is not permitted.',
      status: 403,
    }), {
      status: 403,
      headers: { 'content-type': 'application/problem+json' },
    }));

    await expect(fetchTasks()).rejects.toMatchObject({
      name: 'ApiError',
      status: 403,
      message: 'Task access is not permitted.',
    });
  });
});
