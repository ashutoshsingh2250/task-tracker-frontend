import { expect, test, type Page } from '@playwright/test';

const records = { items: [{ id: '1', actorId: 'user-1', actorType: 'USER', action: 'task.updated', entityType: 'Task', entityId: 'task-1', before: { status: 'TODO' }, after: { status: 'DONE' }, ip: null, userAgent: null, requestId: 'req-1', createdAt: '2026-12-14T10:00:00.000Z' }], nextCursor: 'next-cursor' };

async function mockAuditApi(page: Page) {
  await page.route('**/api/v1/auth/session', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ userId: 'admin-1', tenantId: 'tenant-1', sessionId: 'session-1' }) }));
  await page.route('**/api/v1/audit-logs/exports/export-1', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'export-1', status: 'READY', url: 'https://files.example/audit.csv', error: null }) }));
  await page.route('**/api/v1/audit-logs/exports', async (route) => {
    if (route.request().method() === 'POST') return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id: 'export-1', status: 'QUEUED' }) });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ id: 'export-1', status: 'QUEUED', createdAt: '2026-12-14T10:00:00.000Z' }]) });
  });
  await page.route('**/api/v1/audit-logs*', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(records) }));
  await page.context().addCookies([{ name: 'tt_session', value: 'session', url: 'http://localhost:3000' }]);
}

test('audit log filters and queues a CSV export', async ({ page }) => {
  await mockAuditApi(page);
  await page.goto('/admin/audit');
  await expect(page.getByRole('heading', { name: 'Audit log' })).toBeVisible();
  await expect(page.getByText('task.updated')).toBeVisible();
  const changes = page.getByText('View changes');
  await expect(changes).toBeVisible();
  await expect(page.getByText('"status":"TODO"')).toBeHidden();
  await changes.click();
  await expect(page.getByText('"status":"TODO"')).toBeVisible();
  await expect(page.getByText('"status":"DONE"')).toBeVisible();
  const filtered = page.waitForRequest((request) => request.url().includes('/api/v1/audit-logs?action=task.updated'));
  await page.getByLabel('Action').fill('task.updated');
  await filtered;
  await page.getByRole('button', { name: 'Export CSV' }).click();
  await expect(page.getByRole('status')).toContainText('Audit export queued');
});

test('audit log remains usable on mobile', async ({ page }) => {
  await mockAuditApi(page);
  await page.goto('/admin/audit');
  await expect(page.getByRole('button', { name: 'Next page' })).toBeVisible();
  await expect(page.locator('body')).not.toHaveCSS('overflow-x', 'scroll');
});
