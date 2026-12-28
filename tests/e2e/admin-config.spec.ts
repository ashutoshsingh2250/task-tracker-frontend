import { expect, test, type Page } from '@playwright/test';

const settings = { id: 'tenant-1', name: 'North Workspace', slug: 'north', timezone: 'Asia/Kolkata', locale: 'en', branding: { accent: 'signal' }, passwordPolicy: { minLength: 12 }, sessionPolicy: { idleMinutes: 60, absoluteHours: 24, maxConcurrent: 5 } };
const policy = { defaults: { outsideFencePolicy: 'BLOCK', accuracyThresholdM: 50, duplicatePunchWindowSeconds: 60, clockSkewLimitMinutes: 5, impossibleTravelKmh: 250, regularizationWindowDays: 7, dayCloseBufferMinutes: 180, selfieRequired: false }, overrides: {}, effective: { outsideFencePolicy: 'BLOCK', accuracyThresholdM: 50, duplicatePunchWindowSeconds: 60, clockSkewLimitMinutes: 5, impossibleTravelKmh: 250, regularizationWindowDays: 7, dayCloseBufferMinutes: 180, selfieRequired: false } };

async function mockAdminApi(page: Page) {
  await page.route('https://tile.openstreetmap.org/**', route => route.fulfill({
    contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>',
  }));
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
  await page.route('**/api/v1/sites/site-1/geofences', route => route.fulfill({ json: { id: 'fence-1' } }));
  await page.getByRole('button', { name: 'Save changes' }).click();
});

test('admin setup can choose a map point on mobile', async ({ page }) => {
  await mockAdminApi(page);
  await page.goto('/admin/settings');
  await page.getByRole('button', { name: 'Sites and geofences' }).click();
  await page.getByLabel('Site').selectOption('site-1');
  await page.getByRole('button', { name: 'Add geofence' }).click();
  const picker = page.getByRole('region', { name: 'Geofence map preview' });
  await expect(picker.getByRole('link', { name: 'OpenStreetMap' })).toBeVisible();
  await expect(page.getByLabel('Latitude')).toHaveValue('');
  await picker.click({ position: { x: 140, y: 122 } });
  const marker = picker.locator('.geofence-pin');
  await expect(marker).toBeVisible();
  const original = await page.getByLabel('Longitude').inputValue();
  expect(Number.isFinite(parseFloat(original))).toBeTruthy();
  const box = (await marker.boundingBox())!;
  await page.mouse.move(box.x + 22, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + 56, box.y + 20, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByLabel('Longitude')).not.toHaveValue(original);
  await expect(picker.locator('svg path')).toBeVisible();
  await page.getByLabel('Radius, metres').fill('250');
  await page.getByLabel('Name', { exact: true }).fill('Main gate');
  const lat = Number(await page.getByLabel('Latitude').inputValue());
  const lng = Number(await page.getByLabel('Longitude').inputValue());
  expect(await picker.evaluate(el => el.parentElement!.scrollWidth <= el.parentElement!.clientWidth)).toBe(true);
  await picker.screenshot({ path: test.info().outputPath('picker.png'), scale: 'css' });
  await page.route('**/api/v1/sites/site-1/geofences', route => route.fulfill({ json: { id: 'fence-1' } }));
  const saved = page.waitForRequest(request => request.method() === 'POST' && request.url().endsWith('/geofences'));
  await page.getByRole('button', { name: 'Save changes' }).click();
  expect((await saved).postDataJSON()).toMatchObject({ name: 'Main gate', center: { lat, lng }, radiusM: 250 });
});

test('editing restores the pin and radius and location selection remains optional', async ({ page, context }) => {
  await mockAdminApi(page);
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 19.1234567, longitude: 72.8765432 });
  await page.route('**/api/v1/sites/site-1/geofences?limit=100', route => route.fulfill({ json: { items: [
    { id: 'fence-1', name: 'Main gate', active: true, center: { lat: 18.52, lng: 73.85 }, radiusM: 120 },
  ], nextCursor: null } }));
  await page.goto('/admin/settings?section=sites');
  await page.getByRole('combobox', { name: 'Site', exact: true }).selectOption('site-1');
  await page.getByRole('listitem').filter({ hasText: 'Main gate' }).getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(page.locator('.geofence-pin')).toBeVisible();
  await expect(page.locator('.geofence-map svg path')).toBeVisible();
  await expect(page.getByLabel('Latitude')).toHaveValue('18.52');
  await expect(page.getByLabel('Radius, metres')).toHaveValue('120');
  await page.getByRole('button', { name: 'Use my current location' }).click();
  await expect(page.getByLabel('Latitude')).toHaveValue('19.123457');
  await expect(page.getByLabel('Longitude')).toHaveValue('72.876543');
  await expect(page.locator('.geofence-pin')).toBeInViewport();
});

test('attendance policy names the selected site and an inherited override', async ({ page }) => {
  await mockAdminApi(page);
  await page.goto('/admin/settings');
  const policy = page.getByRole('button', { name: 'Attendance policy' });
  await policy.click();
  await expect(policy).toHaveAttribute('aria-current', 'page');
  await page.mouse.move(0, 0);
  const selected = await policy.evaluate(el => getComputedStyle(el).backgroundColor);
  await policy.hover();
  await expect(policy).toHaveCSS('background-color', selected);
  await policy.locator('..').screenshot({ path: test.info().outputPath('policy.png'), scale: 'css' });
  await expect(page.getByText('Choose a site to review its override.')).toBeVisible();
  await page.getByRole('combobox', { name: 'Site', exact: true }).selectOption('site-1');
  await expect(page.getByText('Selected site: North Site')).toBeVisible();
  await expect(page.getByText('Inherited from the tenant policy.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Tenant attendance policy' })).toBeVisible();
});

test('workspace settings save grouped fields and explain a locked timezone', async ({ page }) => {
  await mockAdminApi(page);
  let saved: { timezone?: string; locale?: string; accent?: string; session?: { idleMinutes?: number } } | undefined;
  await page.route('**/api/v1/admin/tenant-settings', async (route) => {
    if (route.request().method() === 'PATCH') {
      saved = route.request().postDataJSON();
      if (saved?.timezone === 'UTC') return route.fulfill({ status: 409, contentType: 'application/problem+json', body: JSON.stringify({ type: 'https://task-tracker.example/problems/tenant-timezone-locked', title: 'Locked', detail: 'private attendance rows' }) });
      return route.fulfill({ json: settings });
    }
    return route.fallback();
  });
  await page.goto('/admin/settings');
  await expect(page.getByRole('group', { name: 'Branding' })).toBeVisible();
  for (const key of ['idleMinutes', 'absoluteHours', 'maxConcurrent']) {
    const field = page.locator('input[name=' + key + ']');
    const original = await field.inputValue();
    await field.clear();
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(field).toBeFocused();
    await expect(field).toHaveAccessibleDescription('Complete this field.');
    expect(saved).toBeUndefined();
    await field.fill(original);
  }
  await expect(page.getByText('12–128 characters, and not your email. This rule is set by the workspace and is not edited here.')).toBeVisible();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect.poll(() => saved?.accent).toBe('signal');
  expect(saved).toMatchObject({ timezone: 'Asia/Kolkata', locale: 'en', session: { idleMinutes: 60, absoluteHours: 24, maxConcurrent: 5 } });
  await expect(page.getByRole('button', { name: 'Save changes' })).toHaveCSS('cursor', 'pointer');
  await expect(page.getByRole('link').first()).toHaveCSS('cursor', 'pointer');
  await page.getByRole('combobox', { name: 'Timezone' }).selectOption('UTC');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.locator('p[role="alert"]')).toContainText('The timezone cannot change after attendance has been recorded.');
  await expect(page.locator('p[role="alert"]')).not.toContainText('private attendance rows');
});

test('a logo outside the upload rules stays on the page', async ({ page }) => {
  await mockAdminApi(page);
  await page.goto('/admin/settings');
  await page.locator('input[type=file]').setInputFiles({ name: 'logo.txt', mimeType: 'text/plain', buffer: Buffer.from('nope') });
  await expect(page.locator('p[role="alert"]')).toContainText('Choose a PNG, JPEG, or WebP logo up to 2 MiB.');
});

test('logo rejects empty and oversized files and allows same-file retry after failure', async ({ page }, info) => {
  await mockAdminApi(page);
  const sizes: number[] = [];
  await page.route('**/tenant-settings/logo-upload', async (route) => {
    sizes.push(route.request().postDataJSON().sizeBytes);
    if (sizes.length === 1) return route.fulfill({ status: 503, json: {} });
    return route.fulfill({ json: { key: 'test', uploadUrl: '/test-logo', method: 'PUT', headers: {} } });
  });
  await page.route('**/test-logo', (route) => route.fulfill({ status: 200 }));
  await page.goto('/admin/settings');
  const picker = page.locator('input[type=file]');
  const button = page.getByRole('button', { name: 'Upload logo' });
  const select = (size: number) => picker.setInputFiles({ name: 'sample.png', mimeType: 'image/png', buffer: Buffer.alloc(size) });
  for (const size of [0, 2097153]) {
    await select(size);
    await expect(button).toHaveAccessibleDescription(/Choose a PNG/);
  }
  expect(sizes).toEqual([]);
  await button.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('logo.png') });
  await select(2097152);
  await expect.poll(() => sizes.length).toBe(1);
  await expect(button).toBeEnabled();
  await select(2097152);
  await expect(page.locator('#logo-error')).toHaveCount(0);
  await expect(button).toBeEnabled();
  expect(sizes).toEqual([2097152, 2097152]);
});

test('policy distinguishes a blank close buffer from an explicit zero', async ({ page }) => {
  await mockAdminApi(page);
  await page.goto('/admin/settings');
  await page.getByRole('button', { name: 'Attendance policy' }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
  const field = page.locator('input[name=dayCloseBufferMinutes]');
  await field.clear();
  await page.locator('form:has(#policy-form-title) button[type=submit]').click();
  await expect(field).toBeFocused();
  await expect(field).toHaveAccessibleDescription('Complete this field.');
  await field.fill('0');
  await expect(field).not.toHaveAttribute('aria-invalid', 'true');
  await expect(field).toHaveValue('0');
});
