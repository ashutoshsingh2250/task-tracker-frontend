import { test, expect } from '@playwright/test';

test('Today displays the offline cached-state boundary and pending queue count', async ({ page }) => {
  await page.route('**/api/v1/auth/session', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'user-1', tenantId: 'tenant-1', status: 'ACTIVE', permissions: [] }) }));
  await page.route('**/api/v1/reports/today', (route) => route.abort('failed'));
  await page.route('**/api/v1/users/me/context', (route) => route.abort('failed'));
  await page.goto('/offline-today');
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Attendance is unavailable offline' })).toBeVisible();
  await expect(page.getByText('No punches are waiting to sync.')).toBeVisible();
});

test('the production service worker does not cache API requests', async ({ page, context }) => {
  await page.goto('/');
  const swResponse = await page.request.get('/serwist/sw.js');
  expect(swResponse.status()).toBe(200);
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('/serwist/sw.js', { scope: '/' });
    await navigator.serviceWorker.ready;
  });
  const registration = await context.serviceWorkers();
  expect(registration.length).toBeGreaterThan(0);
  const cachesWithApi = await page.evaluate(async () => {
    const names = await caches.keys();
    const matches: string[] = [];
    for (const name of names) {
      const cache = await caches.open(name);
      const requests = await cache.keys();
      for (const request of requests) if (new URL(request.url).pathname.startsWith('/api/')) matches.push(request.url);
    }
    return matches;
  });
  expect(cachesWithApi).toEqual([]);
});
