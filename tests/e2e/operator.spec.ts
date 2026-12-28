import { expect, test } from '@playwright/test';

test('operator can connect, provision a workspace, and lock the console', async ({ page }) => {
  await page.goto('http://127.0.0.1:3000/operator');
  await page.waitForLoadState('networkidle');
  await expect(page.getByRole('heading', { level: 1, name: 'Tenant operator console' })).toBeVisible();
  let writes = 0;
  let created = false;
  let credentialSent = false;
  await page.route('http://127.0.0.1:4010/api/v1/operator/tenants', async (route) => {
    const method = route.request().method();
    const cors = {
      'Access-Control-Allow-Origin': 'http://127.0.0.1:3000',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Private-Network': 'true',
    };
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    expect(route.request().headers().cookie).toBeUndefined();
    expect(route.request().headers().authorization).toBe('Bearer local-operator-key');
    credentialSent = true;
    if (method === 'GET') return route.fulfill({ status: 200, headers: cors, json: [] });
    writes++;
    created = true;
    return route.fulfill({ status: 201, headers: cors, json: {
      id: 'tenant-new', slug: 'north-shop', name: 'North Shop', timezone: 'Asia/Kolkata', invitationQueued: true,
    } });
  });
  await page.getByLabel('Operator access key').fill('local-operator-key');
  await page.getByRole('button', { name: 'Unlock and load workspaces' }).click();
  await expect(page.getByRole('heading', { name: 'Create a workspace' })).toBeVisible();
  const height = await page.locator('select[name=timezone]').evaluate((select) => select.getBoundingClientRect().height);
  for (const input of await page.locator('form input').all()) {
    expect(await input.evaluate((field) => field.getBoundingClientRect().height)).toBe(height);
  }
  await page.getByLabel('Workspace name').fill('North Shop');
  await expect(page.locator('select[name=timezone]')).toHaveValue('Asia/Kolkata');
  await page.getByLabel('Workspace slug').fill('north-shop');
  await page.getByLabel('Tenant admin name').fill('Asha Patel');
  await page.getByLabel('Tenant admin email').fill('asha@example.test');
  const name = page.locator('[name=name]');
  const slug = page.locator('[name=slug]');
  await name.fill('   ');
  await slug.fill('bad slug');
  await page.getByRole('button', { name: 'Create workspace' }).click();
  await expect(name).toBeFocused();
  await expect(name).toHaveAccessibleDescription('Complete this field.');
  await expect(slug).toHaveAccessibleDescription(/Use lowercase.*Check the value/);
  expect(writes).toBe(0);
  await name.fill('North Shop');
  await slug.fill('north-shop');
  await page.locator('form').evaluate((form: HTMLFormElement) => { form.requestSubmit(); form.requestSubmit(); });
  await expect(page.getByText('Workspace north-shop was created and its invitation was queued.')).toBeVisible();
  await expect(page.getByText('/t/north-shop/login')).toBeVisible();
  expect(created).toBe(true);
  expect(writes).toBe(1);
  expect(credentialSent).toBe(true);
  await page.getByRole('button', { name: 'Lock console' }).click();
  await expect(page.getByLabel('Operator access key')).toBeVisible();
});

test('operator console has no horizontal overflow at narrow widths', async ({ page }) => {
  await page.goto('http://127.0.0.1:3000/operator');
  for (const theme of ['light', 'dark']) {
    const contrast = await page.locator('[name=credential]').evaluate((input, mode) => {
      document.documentElement.dataset.theme = mode;
      const luminance = (color: string) => {
        const [r, g, b] = color.match(/\d+/g)!.slice(0, 3).map(Number).map((channel) => {
          const value = channel / 255;
          return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const style = getComputedStyle(input);
      const border = luminance(style.borderTopColor);
      const surface = luminance(style.backgroundColor);
      return (Math.max(border, surface) + 0.05) / (Math.min(border, surface) + 0.05);
    }, theme);
    expect(contrast).toBeGreaterThanOrEqual(3);
  }
  for (const width of [360, 768, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
});

test('operator keeps the workspace form available after provisioning fails', async ({ page }) => {
  await page.goto('http://127.0.0.1:3000/operator');
  await page.route('http://127.0.0.1:4010/api/v1/operator/tenants', async (route) => {
    const cors = { 'Access-Control-Allow-Origin': 'http://127.0.0.1:3000', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Private-Network': 'true' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (route.request().method() === 'GET') return route.fulfill({ status: 200, headers: cors, json: [] });
    return route.fulfill({ status: 503, headers: cors, json: { detail: 'internal operator details' } });
  });
  await page.getByLabel('Operator access key').fill('local-operator-key');
  await page.getByRole('button', { name: 'Unlock and load workspaces' }).click();
  await page.getByLabel('Workspace name').fill('North Shop');
  await page.getByLabel('Workspace slug').fill('north-shop');
  await page.getByLabel('Tenant admin name').fill('Asha Patel');
  await page.getByLabel('Tenant admin email').fill('asha@example.test');
  await page.getByRole('button', { name: 'Create workspace' }).click();
  await expect(page.locator('p[role="alert"]')).toContainText('The operator service could not complete the request.');
  await expect(page.getByLabel('Workspace name')).toHaveValue('North Shop');
  await expect(page.getByText('internal operator details')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Lock console' })).toBeVisible();
});

test('operator distinguishes invitation queueing from delivery', async ({ page }) => {
  await page.goto('http://127.0.0.1:3000/operator');
  await page.route('http://127.0.0.1:4010/api/v1/operator/tenants', async (route) => {
    const cors = { 'Access-Control-Allow-Origin': 'http://127.0.0.1:3000', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Private-Network': 'true' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (route.request().method() === 'GET') return route.fulfill({ status: 200, headers: cors, json: [] });
    return route.fulfill({ status: 201, headers: cors, json: { id: 'tenant-new', slug: 'north-shop', name: 'North Shop', timezone: 'Asia/Kolkata', invitationQueued: false } });
  });
  await page.getByLabel('Operator access key').fill('local-operator-key');
  await page.getByRole('button', { name: 'Unlock and load workspaces' }).click();
  await page.getByLabel('Workspace name').fill('North Shop');
  await page.getByLabel('Workspace slug').fill('north-shop');
  await page.getByLabel('Tenant admin name').fill('Asha Patel');
  await page.getByLabel('Tenant admin email').fill('asha@example.test');
  await page.getByRole('button', { name: 'Create workspace' }).click();
  await expect(page.locator('p[role="alert"]')).toContainText('Workspace north-shop was created, but its invitation could not be queued.');
  await expect(page.locator('p[role="alert"]')).not.toContainText('delivered');
});
