import type { TaskResponse } from '../../lib/api/generated/types.gen';
import { expect, test } from '@playwright/test';

let detailTask: TaskResponse;
const task = {
  id: 'task-1', title: 'Inspect the packing line', status: { id: 'status-todo', name: 'To do', category: 'TODO' as const }, priority: 'HIGH' as const, assigneeId: null, creatorId: 'user-1', parentId: null,
  startAt: null, dueAt: '2026-12-18T10:00:00.000Z', completedAt: null, recurrenceRule: null, recurrenceTimeZone: null, recurrenceSourceId: null, recurrenceDate: null,
  overdue: false, version: 1, archivedAt: null, createdAt: '2026-12-14T10:00:00.000Z', updatedAt: '2026-12-14T10:00:00.000Z', description: 'Check the safety guard.', subtaskCount: 0, openSubtaskCount: 0, watching: false,
};

async function setupTaskApi(page: import('@playwright/test').Page) {
  await page.route('**/api/v1/auth/session', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ userId: 'user-1', tenantId: 'tenant-1', sessionId: 'session-1' }) }));
  await page.route('**/api/v1/tasks/board**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ columns: [{ status: { id: 'status-todo', name: 'To do', category: 'TODO', position: 0, active: true, createdAt: '', updatedAt: '' }, items: [{ ...task }], nextCursor: null }] }) }));
  await page.route('**/api/v1/tasks?**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [{ ...task }], nextCursor: null }) }));
  await page.route('**/api/v1/tasks/task-1/activity', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [], nextCursor: null }) }));
  await page.route('**/api/v1/tasks/task-1/watchers', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [], nextCursor: null }) }));
  await page.route('**/api/v1/tasks/task-1/comments', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [], nextCursor: null }) }));
  await page.route('**/api/v1/tasks/task-1/attachments', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) }));
  await page.route('**/api/v1/tasks/task-1', (route) => new URL(route.request().url()).pathname === '/api/v1/tasks/task-1' && route.request().method() === 'GET' ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...task }) }) : route.continue());
  await page.route('**/api/v1/task-statuses', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ id: 'status-todo', name: 'To do', category: 'TODO', position: 0, active: true, createdAt: '', updatedAt: '' }]) }));
  await page.route('**/api/v1/auth/me', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ userId: 'user-1' }) }));
  await page.context().addCookies([{ name: 'tt_session', value: 'session', url: 'http://localhost:3000' }]);
}

test('Today links server-provided due tasks to task detail', async ({ page }) => {
  await page.route('**/api/v1/auth/session', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ userId: 'user-1', tenantId: 'tenant-1', sessionId: 'session-1' }) }));
  await page.route('**/api/v1/reports/today', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ asOf: '2026-12-14T08:00:00.000Z', date: '2026-12-14', punchState: null, punchSession: { open: false, startedAt: null }, flaggedCount: 0, dueTasks: [{ id: 'task-1', title: 'Inspect the packing line', dueAt: '2026-12-14T10:00:00.000Z', priority: 'HIGH' }], leave: [] }) }));
  await page.route('**/api/v1/leave/balances/mine', (route) => route.fulfill({ json: { items: [], nextCursor: null } }));
  await page.route('**/api/v1/users/me/context', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ site: { id: 'site-1', name: 'North site', timezone: 'UTC' }, team: null, managerName: null, geofences: [] }) }));
  await page.context().addCookies([{ name: 'tt_session', value: 'session', url: 'http://localhost:3000' }]);
  await page.goto('/today');
  const taskLink = page.getByRole('link', { name: 'Inspect the packing line' });
  await expect(taskLink).toHaveAttribute('href', '/tasks/task-1');
  await expect(taskLink).toBeVisible();
});

test('task collaboration suggests directory people and posts selected mentions', async ({ page }) => {
  await setupTaskApi(page);
  await page.route('**/api/v1/users/directory**', async (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.get('q') === 'Sam') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [{ id: 'user-2', name: 'Sam Person' }] }) });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [], nextCursor: null }) });
  });
  let postedBody: unknown;
  await page.route('**/api/v1/tasks/task-1/comments', async (route) => {
    if (route.request().method() === 'POST') {
      postedBody = route.request().postDataJSON();
      await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id: 'comment-1', body: (postedBody as { body: string }).body, createdAt: '2026-12-14T08:00:00.000Z', deletedAt: null }) });
    } else await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [], nextCursor: null }) });
  });
  await page.route('**/api/v1/tasks/task-1', (route) => new URL(route.request().url()).pathname === '/api/v1/tasks/task-1' && route.request().method() === 'GET' ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...task }) }) : route.continue());
  await page.goto('/tasks/task-1');
  const comment = page.getByLabel('Write a comment');
  await comment.fill('Please review @Sam');
  await page.getByRole('button', { name: 'Sam Person' }).click();
  await page.getByRole('button', { name: 'Add comment' }).click();
  await expect.poll(() => postedBody).toEqual({ body: 'Please review @[user-2] ' });
});

test('task list, board, and calendar load server tasks', async ({ page }) => {
  await setupTaskApi(page);
  await page.goto('/tasks');
  await expect(page.getByRole('heading', { name: 'Tasks' })).toBeVisible();
  await expect(page.getByText(task.title)).toBeVisible();
  await page.getByRole('button', { name: 'Board' }).click();
  await expect(page.getByRole('region', { name: /To do/ })).toBeVisible();
  const expand = page.getByRole('link', { name: 'Open task in full page' });
  await expect(expand).toHaveAttribute('href', '/tasks/task-1');
  await expect(page.locator('.dispatch-title')).toBeVisible();
  expect(await expand.evaluate((link) => link.getBoundingClientRect().bottom <= link.closest('li')!.querySelector('.dispatch-title')!.getBoundingClientRect().top)).toBe(true);
  await page.getByRole('button', { name: 'Calendar' }).click();
  await expect(expand).toHaveAttribute('href', '/tasks/task-1');
  await expect(page.getByText(task.title)).toBeVisible();
});

test('archive and restore flows use versioned endpoints', async ({ page }) => {
  await setupTaskApi(page);
  await page.goto('/tasks/task-1');
  await page.evaluate(() => { window.confirm = () => true; });
  let archived = false;
  await page.route('**/api/v1/tasks/task-1?version=1', async (route) => {
    if (route.request().method() === 'DELETE') {
      archived = true;
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...task, archivedAt: '2026-12-14T12:00:00Z', version: 2 }) });
    } else await route.continue();
  });
  await page.getByRole('button', { name: 'Archive task' }).click();
  await expect(page).toHaveURL(/\/tasks$/);
  expect(archived).toBe(true);

  await page.route('**/api/v1/tasks/task-1', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...task, archivedAt: '2026-12-14T12:00:00Z', version: 2 }) }));
  let restored = false;
  await page.route('**/api/v1/tasks/task-1/restore', async (route) => {
    restored = route.request().postDataJSON().version === 2;
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...task, version: 3 }) });
  });
  await page.goto('/tasks/archived/task-1');
  await page.getByRole('button', { name: 'Restore task' }).click();
  await expect(page).toHaveURL(/\/tasks\/task-1$/);
  expect(restored).toBe(true);
});

test('task board supports keyboard moves and column pagination', async ({ page }) => {
  await setupTaskApi(page);
  await page.unroute('**/api/v1/tasks/board**');
  let boardReads = 0;
  await page.route('**/api/v1/tasks/board**', async (route) => {
    const params = new URL(route.request().url()).searchParams;
    if (params.has('sort')) return route.fulfill({ status: 400, json: { title: 'Unsupported board sort' } });
    boardReads += 1;
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ columns: [
      { status: { id: 'status-todo', name: 'To do', category: 'TODO', position: 0, active: true, createdAt: '', updatedAt: '' }, items: [task], nextCursor: 'next-column-page' },
      { status: { id: 'status-progress', name: 'In progress', category: 'IN_PROGRESS', position: 1, active: true, createdAt: '', updatedAt: '' }, items: [], nextCursor: null },
    ] }) });
  });
  await page.route('**/api/v1/tasks/board/status-todo?**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [{ ...task, id: 'task-2', title: 'Second task' }], nextCursor: null }) }));
  let moveBody: unknown;
  await page.route('**/api/v1/tasks/task-1/move', async (route) => {
    moveBody = route.request().postDataJSON();
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...task, status: { id: 'status-progress', name: 'In progress', category: 'IN_PROGRESS' }, version: 2 }) });
  });
  await page.goto('/tasks/board');
  await expect(page.getByLabel('Sort', { exact: true })).toHaveCount(0);
  const filtered = page.waitForResponse((response) => response.url().includes('/tasks/board?') && new URL(response.url()).searchParams.get('q') === 'Inspect');
  await page.getByLabel('Search tasks').fill('Inspect');
  await filtered;
  const more = page.waitForRequest('**/tasks/board/status-todo?**');
  await page.getByRole('button', { name: 'Load more tasks' }).click();
  expect(new URL((await more).url()).searchParams.get('q')).toBe('Inspect');
  await expect(page.getByRole('link', { name: 'Second task' })).toBeAttached();
  const status = page.getByLabel('Status: Inspect the packing line');
  await expect(status).toHaveValue('status-todo');
  await expect(status.locator('option')).toHaveText(['To do', 'In progress']);
  await expect(page.getByLabel('Move task: Inspect the packing line')).toBeVisible();
  await page.getByLabel('Status: Inspect the packing line').selectOption('status-progress');
  await expect.poll(() => moveBody).toMatchObject({ statusId: 'status-progress', afterTaskId: null, version: 1 });
  expect(boardReads).toBeGreaterThanOrEqual(1);
});


test('calendar distinguishes low and medium priorities and highlights only work in progress', async ({ page }) => {
  await setupTaskApi(page);
  await page.route('**/api/v1/tasks?**', (route) => route.fulfill({ json: { items: [
    { ...task, priority: 'LOW' },
    { ...task, id: 'task-2', title: 'Check stock', priority: 'MEDIUM', status: { ...task.status, name: 'In progress', category: 'IN_PROGRESS' } },
  ], nextCursor: null } }));
  await page.goto('/tasks/calendar');
  const rows = page.locator('.agenda-row');
  const active = rows.filter({ hasText: 'Check stock' });
  const idle = rows.filter({ hasText: task.title });
  await expect(active).toBeVisible();
  const deadlineColumn = await rows.locator('time').evaluateAll((times) => times.map((time) => time.getBoundingClientRect().left));
  expect(deadlineColumn).toHaveLength(2);
  expect(deadlineColumn[0]).toBe(deadlineColumn[1]);
  expect(await active.evaluate((row) => row.querySelector('time')!.getBoundingClientRect().right < row.querySelector('a')!.getBoundingClientRect().left)).toBe(true);
  await expect(idle).toHaveCSS('box-shadow', 'none');
  await expect(active).toHaveCSS('box-shadow', /inset/);
  await expect(active.getByText('In progress')).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  const color = (label: string) => rows.getByText(label, { exact: true }).evaluate((el) => getComputedStyle(el).color);
  expect(await color('Low')).not.toBe(await color('Medium'));
});

test('task calendar navigates months and applies server date ranges', async ({ page }) => {
  await setupTaskApi(page);
  const requestedRanges: string[] = [];
  await page.route('**/api/v1/tasks?**', async (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.has('dueFrom')) requestedRanges.push(`${url.searchParams.get('dueFrom')}|${url.searchParams.get('dueTo')}`);
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [{ ...task }], nextCursor: null }) });
  });
  await page.goto('/tasks/calendar');
  await expect(page.getByRole('heading', { name: /December 2026/ })).toBeVisible();
  const previousRange = requestedRanges.at(-1);
  await page.getByRole('button', { name: 'Next month' }).click();
  await expect(page.getByRole('heading', { name: /January 2027/ })).toBeVisible();
  await expect.poll(() => requestedRanges.at(-1)).not.toBe(previousRange);
  const rangeStart = new Date(requestedRanges.at(-1)!.split('|')[0]!);
  const rangeEnd = new Date(requestedRanges.at(-1)!.split('|')[1]!);
  expect(rangeStart.getFullYear()).toBe(2027);
  expect(rangeStart.getMonth()).toBe(0);
  expect(rangeStart.getDate()).toBe(1);
  expect(rangeEnd.getFullYear()).toBe(2027);
  expect(rangeEnd.getMonth()).toBe(0);
  expect(rangeEnd.getDate()).toBe(31);
});


test('task detail submits priority, schedule, assignment and recurrence edits', async ({ page }) => {
  await setupTaskApi(page);
  detailTask = { ...task };
  await page.route('**/api/v1/tasks/task-1', (route) => route.request().method() === 'GET' ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(detailTask) }) : route.continue());
  await page.goto('/tasks/task-1');
  await page.getByLabel('Priority').selectOption('URGENT');
  await page.route('**/api/v1/users/directory**', async (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.get('q') === 'Sam') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [{ id: 'user-2', name: 'Sam Person' }] }) });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [], nextCursor: null }) });
  });
  await page.getByLabel('Assignee').fill('Sam');
  await page.getByRole('button', { name: 'Sam Person' }).click();
  await page.getByLabel('Start date and time').fill('2026-12-15T09:30');
  await page.getByLabel('Recurrence rule').fill('FREQ=DAILY;INTERVAL=2');
  const due = page.getByLabel('Due date');
  await due.fill('2026-12-15T09:29');
  await page.getByRole('button', { name: 'Save recurrence' }).click();
  await expect(due).toBeFocused();
  await expect(due).toHaveAccessibleDescription(/on or after the start/);
  await expect.poll(() => due.evaluate((input) => {
    const panel = input.closest('dialog')?.getBoundingClientRect();
    const error = document.getElementById(input.getAttribute('aria-describedby')!);
    return input.closest('label')!.getBoundingClientRect().top >= (panel?.top ?? 0)
      && error!.getBoundingClientRect().bottom <= (panel?.bottom ?? innerHeight);
  })).toBe(true);
  await due.fill('2026-12-16T17:00');
  await expect(due).not.toHaveAttribute('aria-invalid', 'true');
  let updateBody: unknown;
  await page.route('**/api/v1/tasks/task-1', async (route) => {
    if (route.request().method() === 'PATCH') {
      updateBody = route.request().postDataJSON();
      detailTask = { ...detailTask, priority: 'URGENT', recurrenceRule: 'FREQ=DAILY;INTERVAL=2', version: 2 };
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(detailTask) });
    } else await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(detailTask) });
  });
  await page.getByRole('button', { name: 'Save recurrence' }).click();
  await expect.poll(() => updateBody).toMatchObject({ version: 1, priority: 'URGENT', assigneeId: 'user-2', startAt: expect.any(String), dueAt: expect.any(String), recurrenceRule: 'FREQ=DAILY;INTERVAL=2' });
  await expect(page.getByRole('status')).toContainText('Changes saved.');
});


test('task collaboration toggles watching and uploads attachments', async ({ page }) => {
  await setupTaskApi(page);
  let watching = false;
  let attachmentUploaded = false;
  await page.route('**/api/v1/tasks/task-1', async (route) => route.request().method() === 'GET' ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...task, watching }) }) : route.continue());
  await page.route('**/api/v1/tasks/task-1/watchers', async (route) => {
    if (route.request().method() === 'POST') {
      watching = true;
      await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ userId: 'user-1', name: 'Staff' }) });
    } else if (route.request().method() === 'GET') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: watching ? [{ userId: 'user-1', name: 'Staff' }] : [], nextCursor: null }) });
    } else await route.fulfill({ status: 204 });
  });
  await page.route('**/api/v1/tasks/task-1/attachments/url', async (route) => {
    await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id: 'attachment-1', fileName: 'inspection.txt', contentType: 'text/plain', sizeBytes: 5, uploadUrl: 'http://localhost:3000/upload', downloadUrl: 'http://localhost:3000/download' }) });
  });
  await page.route('http://localhost:3000/upload', async (route) => { attachmentUploaded = route.request().method() === 'PUT'; await route.fulfill({ status: 200 }); });
  await page.route('**/api/v1/tasks/task-1/attachments', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(attachmentUploaded ? [{ id: 'attachment-1', fileName: 'inspection.txt', contentType: 'text/plain', sizeBytes: 5 }] : []) }));
  await page.goto('/tasks/task-1');
  await page.getByRole('button', { name: 'Watch task' }).click();
  await expect(page.getByRole('button', { name: 'Stop watching' })).toBeVisible();
  await page.getByLabel('Add attachment').setInputFiles({ name: 'inspection.txt', mimeType: 'text/plain', buffer: Buffer.from('check') });
  await expect(page.getByText('inspection.txt')).toBeVisible();
  expect(attachmentUploaded).toBe(true);
});

test('task collaboration shows attachment upload failures and activity', async ({ page }) => {
  await setupTaskApi(page);
  await page.route('**/api/v1/tasks/task-1/activity', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [{ id: 'activity-1', type: 'UPDATED', actorId: 'user-1', changes: [], createdAt: '2026-12-14T08:00:00.000Z' }], nextCursor: null }) }));
  await page.route('**/api/v1/tasks/task-1/attachments/url', async (route) => route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id: 'attachment-1', fileName: 'inspection.txt', contentType: 'text/plain', sizeBytes: 5, uploadUrl: 'http://localhost:3000/upload-failed', downloadUrl: 'http://localhost:3000/download' }) }));
  await page.route('http://localhost:3000/upload-failed', async (route) => route.fulfill({ status: 500 }));
  await page.goto('/tasks/task-1');
  await expect(page.getByText('Task updated')).toBeVisible();
  await page.getByLabel('Add attachment').setInputFiles({ name: 'inspection.txt', mimeType: 'text/plain', buffer: Buffer.from('check') });
  await expect(page.getByLabel('Add attachment')).toHaveAccessibleDescription(/could not be uploaded/);
  await expect(page.getByRole('alert').filter({ hasText: 'The attachment could not be uploaded.' })).toContainText('The attachment could not be uploaded.');
});

test('task board reports stale move failures and refreshes board data', async ({ page }) => {
  await setupTaskApi(page);
  let boardReads = 0;
  await page.unroute('**/api/v1/tasks/board**');
  await page.route('**/api/v1/tasks/board**', async (route) => {
    const params = new URL(route.request().url()).searchParams;
    if (params.has('sort')) return route.fulfill({ status: 400, json: { title: 'Unsupported board sort' } });
    boardReads += 1;
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ columns: [
      { status: { id: 'status-todo', name: 'To do', category: 'TODO', position: 0, active: true, createdAt: '', updatedAt: '' }, items: [task], nextCursor: null },
      { status: { id: 'status-progress', name: 'In progress', category: 'IN_PROGRESS', position: 1, active: true, createdAt: '', updatedAt: '' }, items: [], nextCursor: null },
    ] }) });
  });
  await page.route('**/api/v1/tasks/task-1/move', async (route) => route.fulfill({ status: 409, contentType: 'application/problem+json', body: JSON.stringify({ title: 'Conflict' }) }));
  await page.goto('/tasks/board');
  await page.getByLabel('Status: Inspect the packing line').selectOption('status-progress');
  await expect(page.getByRole('alert').filter({ hasText: 'The task could not be moved.' }).first()).toContainText('The task could not be moved.');
  await expect.poll(() => boardReads).toBeGreaterThan(1);
});

test('task detail creates and lists a one-level subtask', async ({ page }) => {
  await setupTaskApi(page);
  let createdBody: unknown;
  await page.route('**/api/v1/tasks?parentId=task-1**', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [{ ...task, id: 'subtask-1', title: 'Check the guard latch', parentId: 'task-1' }], nextCursor: null }) }));
  await page.route('**/api/v1/tasks', async (route) => {
    if (route.request().method() === 'POST') {
      createdBody = route.request().postDataJSON();
      await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ ...task, id: 'subtask-1', title: 'Check the guard latch', parentId: 'task-1' }) });
      return;
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [], nextCursor: null }) });
  });
  await page.goto('/tasks/task-1');
  await page.getByLabel('Subtask title').fill('Check the guard latch');
  await page.getByRole('button', { name: 'Add subtask' }).click();
  await expect.poll(() => createdBody).toEqual({ title: 'Check the guard latch', parentId: 'task-1' });
  await expect(page.getByRole('link', { name: 'Check the guard latch' })).toBeVisible();
});


test('task create submits the supported task payload', async ({ page }) => {
  await setupTaskApi(page);
  await page.route('**/api/v1/users/directory**', async (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.get('q') === 'Sam') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [{ id: 'user-2', name: 'Sam Person' }] }) });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [], nextCursor: null }) });
  });
  await page.route('**/api/v1/tasks', async (route) => {
    if (route.request().method() === 'POST') {
      expect(route.request().postDataJSON()).toMatchObject({ title: 'Replace the packing label', description: null, priority: 'MEDIUM', assigneeId: 'user-2' });
      await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ ...task, id: 'task-2', title: 'Replace the packing label' }) });
      return;
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [], nextCursor: null }) });
  });
  await page.goto('/tasks/new');
  await page.getByLabel('Task title').fill('Replace the packing label');
  await page.getByLabel('Assignee').fill('Sam');
  await page.getByRole('button', { name: 'Sam Person' }).click();
  await page.getByRole('button', { name: 'Create task' }).click();
  await expect(page).toHaveURL(/\/tasks\/task-2$/);
});

test('task creation reveals reversed dates and retries one retained draft', async ({ page }) => {
  await setupTaskApi(page);
  let posts = 0;
  await page.route('**/api/v1/tasks', (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    posts++;
    const body = route.request().postDataJSON();
    expect(body.startAt).toBe(body.dueAt);
    return route.fulfill({ status: posts === 1 ? 503 : 201, json: task });
  });
  await page.goto('/tasks/new');
  const title = page.getByLabel('Task title');
  await title.fill('Check dates');
  const due = page.locator('input[name=dueAt]');
  const start = page.locator('.instruction-fields input[type=datetime-local]');
  await due.fill('2026-12-22T09:00');
  await start.fill('2026-12-22T09:01');
  await page.locator('.assignment-fields summary').click();
  const save = page.getByRole('button', { name: 'Create task', exact: true });
  await save.click();
  await expect(due).toBeFocused();
  await expect(due).toHaveAccessibleDescription(/on or after the start/);
  expect(posts).toBe(0);
  await start.fill('2026-12-22T09:00');
  await expect(due).not.toHaveAttribute('aria-invalid', 'true');
  await page.locator('form.work-composer').evaluate((form: HTMLFormElement) => { form.requestSubmit(); form.requestSubmit(); });
  await expect(page.locator('.task-actions [role=alert]')).toBeVisible();
  await expect(title).toHaveValue('Check dates');
  expect(posts).toBe(1);
  await save.click();
  await expect(page).toHaveURL(/\/tasks\/task-1$/);
  expect(posts).toBe(2);
});

test('narrow task views expose filters and direct jumps without horizontal page overflow', async ({ page }) => {
  await setupTaskApi(page);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.route('**/api/v1/tasks/board**', (route) => route.fulfill({ json: {
    columns: ['Intake', 'Inspection', 'Dispatch'].map((name, index) => ({
      status: { id: String(index), name, category: 'TODO', position: index, active: true }, items: [], nextCursor: null,
    })),
  } }));
  await page.goto('/tasks');
  const date = page.locator('.register-row .deadline-short').first();
  await expect(date).toBeVisible();
  expect(await date.evaluate((label) => label.getClientRects().length)).toBe(1);
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await expect(page.getByLabel('Sort')).toBeVisible();
  await page.getByRole('button', { name: 'Board', exact: true }).click();
  await page.getByLabel('Jump to column').selectOption('2');
  await expect(page.getByRole('region', { name: /Dispatch/ })).toBeVisible();
  await page.getByRole('button', { name: 'Previous column' }).click();
  await expect(page.getByRole('region', { name: /Inspection/ })).toBeVisible();
  await page.getByRole('button', { name: 'Calendar', exact: true }).click();
  await page.getByRole('button', { name: 'Show dates' }).click();
  await expect(page.getByRole('button', { name: 'Hide dates' })).toBeVisible();
  expect(await page.getByRole('main').evaluate((main) => main.scrollWidth <= main.clientWidth)).toBe(true);
});

test('first Create task click opens a focused form without fetching more JavaScript', async ({ page }) => {
  await setupTaskApi(page);
  await page.route('**/api/v1/auth/me', (route) => route.fulfill({ json: { userId: 'user-1', permissions: ['tasks:write'], grants: [] } }));
  await page.goto('/tasks');
  await expect(page.getByText(task.title)).toBeVisible();
  const create = page.getByRole('link', { name: 'Create task' });
  await expect(create).toBeVisible();
  await page.route('**/*', (route) => route.request().resourceType() === 'script' ? route.abort() : route.fallback());
  await create.click();
  await expect(page.getByRole('dialog').getByLabel('Task title')).toBeFocused();
  await expect(page).toHaveURL(/\/tasks$/);
});

test('Escape closes one task dialog at a time and restores each opener', async ({ page }) => {
  await setupTaskApi(page);
  const parent = { ...task, subtaskCount: 1, openSubtaskCount: 1 };
  const child = { ...task, id: 'child', title: 'Check the guard latch', parentId: task.id };
  await page.route('**/api/v1/tasks?**', route => route.fulfill({ json: {
    items: [new URL(route.request().url()).searchParams.has('parentId') ? child : parent], nextCursor: null,
  } }));
  await page.route('**/api/v1/tasks/task-1', route => route.fulfill({ json: parent }));
  await page.route('**/api/v1/tasks/child/**', route => route.fulfill({ json:
    route.request().url().endsWith('/attachments') ? [] : { items: [], nextCursor: null },
  }));
  await page.route('**/api/v1/tasks/child', route => route.fulfill({ json: child }));
  await page.goto('/tasks');
  const parentLink = page.getByRole('link', { name: task.title, exact: true });
  const childLink = page.getByRole('link', { name: child.title, exact: true });
  await parentLink.click();
  await childLink.click();
  await expect(page.getByRole('heading', { name: child.title })).toBeVisible();
  await expect(page.locator('dialog[open]')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog[open]')).toHaveCount(1);
  await expect(childLink).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(parentLink).toBeFocused();
});

test('task popups keep the source list, search and keyboard focus in place', async ({ page }) => {
  await setupTaskApi(page);
  await page.route('**/api/v1/auth/me', (route) => route.fulfill({ json: { userId: 'user-1', permissions: ['tasks:write'], grants: [] } }));
  await page.goto('/tasks');
  const search = page.getByRole('searchbox', { name: 'Search tasks' });
  await search.fill('packing');
  const item = page.getByRole('link', { name: task.title });
  await item.focus();
  await item.press('Enter');
  const popup = page.getByRole('dialog');
  await expect(popup.getByRole('heading', { name: task.title })).toBeVisible();
  await expect(popup.locator('p').filter({ hasText: task.description })).toBeVisible();
  await expect(page).toHaveURL(/\/tasks$/);
  await popup.locator('.popup-editor > summary').click();
  const due = popup.locator('input[type="datetime-local"]').first();
  await expect(due).toBeVisible();
  expect(await due.evaluate(el => el.getBoundingClientRect().width)).toBeLessThanOrEqual(320);
  expect(await popup.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await page.keyboard.press('Escape');
  await expect(item).toBeFocused();
  const create = page.getByRole('link', { name: 'Create task' });
  await create.click();
  await expect(popup.getByLabel('Task title')).toBeVisible();
  await popup.getByRole('button', { name: 'Close' }).click();
  await expect(popup).toHaveCount(0);
  await expect(search).toHaveValue('packing');
  await page.getByRole('link', { name: 'Open task in full page' }).click();
  await expect(page).toHaveURL(/\/tasks\/task-1$/);
  await expect(page.getByRole('heading', { name: task.title })).toBeVisible();
  await expect(popup).toHaveCount(0);
});

test('Today opens the new task form over the chosen layout and returns after saving', async ({ page }) => {
  await setupTaskApi(page);
  await page.route('**/api/v1/auth/me', (route) => route.fulfill({ json: { userId: 'user-1', permissions: ['tasks:write'], grants: [] } }));
  await page.route('**/api/v1/reports/today', (route) => route.fulfill({ json: {
    date: '2026-12-14', asOf: '2026-12-14T08:00:00Z', punchSession: { open: false, startedAt: null }, punchState: null, dueTasks: [task], flaggedCount: 0,
  } }));
  await page.route('**/api/v1/users/me/context', (route) => route.fulfill({ json: { site: null, geofences: [] } }));
  await page.route('**/api/v1/tasks', (route) => route.fulfill({ status: 201, json: { ...task, id: 'new-1' } }));
  await page.goto('/today');
  await page.getByRole('button', { name: 'Shift ruler' }).click();
  await page.getByRole('link', { name: /New task/ }).click();
  const popup = page.getByRole('dialog');
  await popup.getByLabel('Task title').fill('Review shipment');
  await popup.getByRole('button', { name: 'Add task' }).click();
  await expect(popup).toHaveCount(0);
  await expect(page).toHaveURL(/\/today$/);
  await expect(page.getByRole('button', { name: 'Shift ruler' })).toHaveAttribute('aria-pressed', 'true');
});

test('comment retains the draft on failure and ignores repeated submits', async ({ page }, info) => {
  await setupTaskApi(page);
  let posts = 0;
  await page.route('**/tasks/task-1/comments', (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    posts++;
    return route.fulfill({ status: posts === 1 ? 503 : 201, json: {} });
  });
  await page.goto('/tasks/task-1');
  const field = page.getByLabel('Write a comment');
  const submit = () => field.evaluate((el: HTMLTextAreaElement) => el.form!.requestSubmit());
  await field.fill('   ');
  await submit();
  await field.fill('Retain this draft');
  await field.evaluate((el: HTMLTextAreaElement) => { el.form!.requestSubmit(); el.form!.requestSubmit(); });
  await expect(page.locator('#comment-error')).toBeVisible();
  await expect(field).toHaveValue('Retain this draft');
  await expect(field).toHaveAccessibleDescription(/.+/);
  expect(posts).toBe(1);
  await field.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('comment.png') });
  await submit();
  await expect(field).toHaveValue('');
  expect(posts).toBe(2);
});
