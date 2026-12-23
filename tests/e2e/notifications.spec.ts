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
  await expect(page.getByRole('heading', { name: 'Dec 14, 2026' })).toBeVisible();
  await expect(page.getByText('Unread', { exact: true })).toBeVisible();
  await expect(page.getByText('Task assigned')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Delivery failures' })).toHaveCount(0);
  await page.route('**/api/v1/notifications/notification-1/read', async (route) => route.fulfill({ status: 204 }));
  await page.getByRole('button', { name: 'Mark as read' }).click();
});

test('notification preferences explain unavailable browser push', async ({ page }) => {
  await mockNotifications(page);
  await page.goto('/notifications');
  await page.getByRole('button', { name: 'Delivery preferences' }).click();
  await expect(page.getByRole('button', { name: 'Enable browser notifications' })).toBeDisabled();
  await expect(page.getByText('On iPhone or iPad, add the app to your home screen before enabling browser notifications.')).toBeVisible();
});

test('an empty inbox stays empty and delivery failures stay restricted', async ({ page }) => {
  let failureRequests = 0;
  await mockNotifications(page);
  await page.route('**/api/v1/notifications', async (route) => {
    if (new URL(route.request().url()).pathname !== '/api/v1/notifications') return route.fallback();
    await route.fulfill({ json: [] });
  });
  await page.route('**/api/v1/notifications/admin/failures', async (route) => {
    failureRequests += 1;
    await route.fulfill({ json: [] });
  });
  await page.goto('/notifications');
  await expect(page.getByText('No notifications yet.')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Unread only' }).check();
  await expect(page.getByText('No unread notifications.')).toBeVisible();
  await expect(page.getByText('Task assigned')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Delivery failures' })).toHaveCount(0);
  expect(failureRequests).toBe(0);
});

test('an authorized viewer can read delivery failures', async ({ page }) => {
  await mockNotifications(page);
  await page.route('**/api/v1/auth/me', async (route) => route.fulfill({ json: { userId: 'user-1', tenantId: 'tenant-1', name: 'Asha', permissions: ['settings:write'], grants: [] } }));
  await page.route('**/api/v1/notifications/admin/failures', async (route) => route.fulfill({ json: [{ id: 'failure-1', channel: 'email', errorClass: 'mailbox-unavailable', occurredAt: '2026-12-14T09:00:00Z' }] }));
  await page.goto('/notifications');
  await expect(page.getByRole('heading', { name: 'Delivery failures' })).toBeVisible();
  await expect(page.getByText('mailbox-unavailable')).toBeVisible();
});
