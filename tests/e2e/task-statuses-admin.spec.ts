import { expect, test } from '@playwright/test';
import type { TaskStatusResponse } from '../../lib/api/generated/types.gen';

test('Tenant Admin can create, reorder, edit, and deactivate a task status', async ({ page, baseURL }) => {
  await page.context().addCookies([{ name: 'tt_session', value: 'session', url: baseURL! }]);
  await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { userId: 'admin-1', tenantId: 'tenant-1', sessionId: 'session-1' } }));
  await page.route('**/api/v1/auth/me', (route) => route.fulfill({ json: {
    userId: 'admin-1', tenantId: 'tenant-1', name: 'Admin', permissions: ['settings:write', 'tasks:read'],
    grants: [{ scope: 'TENANT', systemKey: 'TENANT_ADMIN', permissions: ['settings:write', 'tasks:read'] }],
  } }));
  const statuses: TaskStatusResponse[] = [
    { id: 'todo', name: 'To do', category: 'TODO', position: 0, active: true, createdAt: '', updatedAt: '' },
    { id: 'done', name: 'Done', category: 'DONE', position: 1, active: true, createdAt: '', updatedAt: '' },
  ];
  await page.route('**/api/v1/task-statuses**', async (route) => {
    const request = route.request();
    if (request.method() === 'GET') return route.fulfill({ json: statuses });
    if (request.method() === 'POST') {
      const body = request.postDataJSON() as { name: string; category: TaskStatusResponse['category']; position: number };
      statuses.splice(body.position, 0, { id: 'review', ...body, active: true, createdAt: '', updatedAt: '' });
      statuses.forEach((status, position) => { status.position = position; });
      return route.fulfill({ status: 201, json: statuses.find((status) => status.id === 'review') });
    }
    const id = new URL(request.url()).pathname.split('/').at(-1)!;
    const status = statuses.find((item) => item.id === id)!;
    if (request.method() === 'PATCH') {
      const body = request.postDataJSON() as Partial<TaskStatusResponse>;
      Object.assign(status, body);
      return route.fulfill({ json: status });
    }
    status.active = false;
    return route.fulfill({ json: status });
  });

  await page.goto('/admin/task-statuses');
  await page.getByLabel('Status name').first().fill('Review');
  await page.getByLabel('Category').first().selectOption('REVIEW');
  await page.getByLabel('Board position').first().fill('1');
  await page.getByRole('button', { name: 'Save status' }).click();
  let row = page.getByRole('listitem').filter({ hasText: 'Review' });
  await expect(row).toBeVisible();
  await expect(row).toContainText('Position 2');
  await row.getByRole('button', { name: 'Edit' }).click();
  const editRow = page.getByRole('listitem').filter({ has: page.locator('input[name="name"]') });
  await editRow.getByLabel('Status name').fill('Quality review');
  await editRow.getByLabel('Board position').fill('2');
  await editRow.getByRole('button', { name: 'Save status' }).click();
  row = page.getByRole('listitem').filter({ hasText: 'Quality review' });
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: 'Deactivate' }).click();
  await row.getByRole('button', { name: 'Confirm deactivation' }).click();
  await expect(row).toContainText('Inactive');
  await expect(row.getByRole('button', { name: 'Deactivate' })).toHaveCount(0);
});
