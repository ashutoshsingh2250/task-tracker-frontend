import { test, expect } from '@playwright/test';

test('offline punch syncs once on reconnect with the original device evidence', async ({ page, context, baseURL }) => {
  const identity = { tenantId: 'tenant-1', userId: 'user-1', sessionId: 'session-1' };
  await context.addCookies([{ name: 'tt_session', value: 'session', url: baseURL! }]);
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 18.52, longitude: 73.85, accuracy: 10 });
  const keys: string[] = [];
  let contextLoads = 0;
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/auth/session')) return route.fulfill({ json: identity });
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { ...identity, name: 'Asha', permissions: [], grants: [] } });
    if (path.endsWith('/reports/today')) return route.fulfill({ json: {
      date: '2026-12-14', asOf: new Date().toISOString(), accuracyThresholdM: 100, punchState: null,
      punchSession: { open: !!keys.length, startedAt: null }, dueTasks: [], leave: [], flaggedCount: 0,
    } });
    if (path.endsWith('/punches/sync')) {
      const { items } = route.request().postDataJSON();
      expect(items).toHaveLength(1);
      expect(items[0]).toMatchObject({ punch: { type: 'IN', accuracyM: 10 }, device: { sequence: 1, signature: expect.any(String) }, capturedAt: expect.any(String) });
      keys.push(items[0].idempotencyKey);
      return route.fulfill({ json: { results: [{ idempotencyKey: keys[0], replayed: false, punch: { serverTime: new Date().toISOString(), status: 'FLAGGED' } }] } });
    }
    if (path.endsWith('/schedule')) return route.fulfill({ json: { timezone: 'UTC', shift: null, day: null, punches: [] } });
    if (path.endsWith('/context')) {
      contextLoads++;
      return route.fulfill({ json: { site: null, geofences: [] } });
    }
    return route.fulfill({ json: path.includes('notifications') ? [] : { items: [], nextCursor: null } });
  });
  await page.route('**/api/v1/reports/today', route => route.fulfill({ status: 408, json: {} }), { times: 1 });
  await page.goto('/today');
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  await expect(page.getByRole('main').getByRole('alert').filter({ hasText: 'Today could not load' })).toBeVisible();
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await page.getByRole('button', { name: 'Check in', exact: true }).click();
  const slider = page.getByRole('slider', { name: 'Check in' });
  await expect(slider).toBeVisible();
  expect(contextLoads).toBe(1);
  const handle = slider.locator('.cursor-grab');
  const box = (await handle.boundingBox())!;
  const track = (await slider.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(track.x + track.width - 16, box.y + box.height / 2, { steps: 4 });
  await expect(slider).toHaveAttribute('aria-valuenow', '100');
  await handle.dispatchEvent('pointercancel', { pointerId: 1, pointerType: 'mouse', isPrimary: true });
  await page.mouse.up();
  await expect(slider).toHaveAttribute('aria-valuenow', '0');
  await context.setOffline(true);
  await page.waitForFunction(() => !navigator.onLine);
  for (let i = 0; i < 10; i++) await slider.press('ArrowRight');
  await slider.press('Enter');
  await expect(page.getByText(/Saved on this phone/)).toBeVisible();
  expect(keys).toEqual([]);
  await context.setOffline(false);
  await expect(page.getByText(/Synced 1 punch/)).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByRole('slider', { name: 'Check out' })).toBeVisible();
  expect(keys).toEqual([expect.any(String)]);
});
