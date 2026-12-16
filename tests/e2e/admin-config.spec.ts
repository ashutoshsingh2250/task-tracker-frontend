import { expect, test, type Page } from '@playwright/test';

const settings = { id: 'tenant-1', name: 'North Workspace', slug: 'north', timezone: 'Asia/Kolkata', locale: 'en', branding: { accent: { color: 'signal' } }, passwordPolicy: { minLength: 12 }, sessionPolicy: { idleMinutes: 60, absoluteHours: 24, maxConcurrent: 5 } };
const policy = { defaults: { outsideFencePolicy: 'BLOCK', accuracyThresholdM: 50, duplicatePunchWindowSeconds: 60, clockSkewLimitMinutes: 5, impossibleTravelKmh: 250, regularizationWindowDays: 7, dayCloseBufferMinutes: 180, selfieRequired: false }, overrides: {}, effective: { outsideFencePolicy: 'BLOCK', accuracyThresholdM: 50, duplicatePunchWindowSeconds: 60, clockSkewLimitMinutes: 5, impossibleTravelKmh: 250, regularizationWindowDays: 7, dayCloseBufferMinutes: 180, selfieRequired: false } };

async function mockAdminApi(page: Page) {
  await page.route('**/api/v1/auth/session', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ userId: 'admin-1', tenantId: 'tenant-1', sessionId: 'session-1' }) }));
  await page.route('**/api/v1/auth/me', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ userId: 'admin-1', tenantId: 'tenant-1', name: 'Admin', email: 'admin@example.test', permissions: ['settings:write', 'org:read', 'org:write', 'geofences:write', 'attendance:configure'], grants: [] }) }));
  await page.route('**/api/v1/admin/tenant-settings', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(settings) }));
  await page.route('**/api/v1/sites?**', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [{ id: 'site-1', name: 'North Site', timezone: 'Asia/Kolkata', address: null, legalEntityId: null, deletedAt: null }], nextCursor: null }) }));
  await page.route('**/api/v1/attendance-policy', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(policy) }));
  await page.route('**/api/v1/sites/site-1/attendance-policy', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ siteId: 'site-1', tenant: policy.effective, overrides: {}, effective: policy.effective }) }));
  await page.route('**/api/v1/sites/site-1/geofences?limit=100', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [], nextCursor: null }) }));
  await page.context().addCookies([{ name: 'tt_session', value: 'session', url: 'http://localhost:3000' }]);
}

test('admin setup works on desktop with keyboard geofence picker fallback', async ({ page }) => {
  await mockAdminApi(page);
  await page.goto('/admin/settings');
  await expect(page.getByRole('heading', { name: 'Workspace configuration' })).toBeVisible();
  await page.getByRole('button', { name: 'Sites and geofences' }).click();
  await page.getByLabel('Site').selectOption('site-1');
  await page.getByRole('button', { name: 'Add geofence' }).click();
  await page.getByRole('button', { name: 'Use coordinate fields' }).click();
  await page.getByLabel('Name', { exact: true }).fill('North gate');
  await page.getByLabel('Latitude').fill('18.5204');
  await page.getByLabel('Longitude').fill('73.8567');
  await page.getByLabel('Radius, metres').fill('250');
  await expect(page.getByRole('status')).toContainText('Map preview is off');
  await page.getByRole('button', { name: 'Save changes' }).click();
});

test('admin setup can choose a map point on mobile', async ({ page }) => {
  await mockAdminApi(page);
  await page.goto('/admin/settings');
  await page.getByRole('button', { name: 'Sites and geofences' }).click();
  await page.getByLabel('Site').selectOption('site-1');
  await page.getByRole('button', { name: 'Add geofence' }).click();
  await page.getByRole('button', { name: 'Choose 18.5204, 73.8567' }).click();
  await expect(page.getByLabel('Latitude')).toHaveValue('18.5204');
  await expect(page.getByLabel('Longitude')).toHaveValue('73.8567');
});

test('attendance policy names the selected site and an inherited override', async ({ page }) => {
  await mockAdminApi(page);
  await page.goto('/admin/settings');
  await page.getByRole('button', { name: 'Attendance policy' }).click();
  await expect(page.getByText('Choose a site to review its override.')).toBeVisible();
  await page.getByRole('combobox', { name: 'Site', exact: true }).selectOption('site-1');
  await expect(page.getByText('Selected site: North Site')).toBeVisible();
  await expect(page.getByText('Inherited from the tenant policy.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Tenant attendance policy' })).toBeVisible();
});
