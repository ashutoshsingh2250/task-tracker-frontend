import { expect, test, type Page } from '@playwright/test';

async function mockNotifications(page: Page) {
  await page.route('**/api/v1/auth/session', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ userId: 'user-1', tenantId: 'tenant-1', sessionId: 'session-1' }) }));
  await page.route('**/api/v1/auth/me', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ userId: 'user-1', tenantId: 'tenant-1', name: 'Asha', email: 'asha@example.test', permissions: [], grants: [] }) }));
  await page.route('**/api/v1/notifications', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ id: 'notification-1', title: 'Task assigned', body: 'Review the inspection notes.', createdAt: '2026-12-14T08:00:00Z', readAt: null }]) }));
  await page.route('**/api/v1/notifications/preferences', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ email: true, push: false }) }));
  await page.route('**/api/v1/notifications/push/config', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ enabled: false, publicKey: null }) }));
  await page.context().addCookies([{ name: 'tt_session', value: 'session', url: 'http://localhost:3000' }]);
}

test('notification inbox supports marking an item read', async ({ page }) => {
  await mockNotifications(page);
  await page.goto('/notifications');
  await expect(page.getByRole('heading', { name: 'Notifications' })).toBeVisible();
  await expect(page.getByText('Task assigned')).toBeVisible();
  await page.route('**/api/v1/notifications/notification-1/read', async (route) => route.fulfill({ status: 204 }));
  await page.getByRole('button', { name: 'Mark as read' }).click();
});

test('notification preferences explain unavailable browser push', async ({ page }) => {
  await mockNotifications(page);
  await page.goto('/notifications');
  await expect(page.getByRole('button', { name: 'Enable browser notifications' })).toBeDisabled();
});
