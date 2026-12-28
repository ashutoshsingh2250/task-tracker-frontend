import { expect, test } from '@playwright/test';

test('Tenant Admin can create, edit, and remove a site holiday', async ({ page, baseURL }) => {
  await page.context().addCookies([{ name: 'tt_session', value: 'session', url: baseURL! }]);
  await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { userId: 'admin-1', tenantId: 'tenant-1', sessionId: 'session-1' } }));
  await page.route('**/api/v1/auth/me', (route) => route.fulfill({ json: {
    userId: 'admin-1', tenantId: 'tenant-1', name: 'Admin', permissions: ['attendance:configure'],
    grants: [{ scope: 'TENANT', systemKey: 'TENANT_ADMIN', permissions: ['attendance:configure'] }],
  } }));
  await page.route('**/api/v1/sites?**', (route) => route.fulfill({ json: { items: [{ id: 'site-1', name: 'North site', timezone: 'Asia/Kolkata' }], nextCursor: null } }));
  let attempts = 0;
  let holidays: Array<{ id: string; siteId: string | null; name: string; date: string; createdAt: string; updatedAt: string }> = [];
  await page.route('**/api/v1/holidays**', async (route) => {
    const request = route.request();
    if (request.method() === 'GET') return route.fulfill({ json: { items: holidays, nextCursor: null } });
    if (request.method() === 'POST') {
      if (++attempts === 1) return route.fulfill({ status: 409, json: {} });
      const body = request.postDataJSON() as { name: string; date: string; siteId: string | null };
      holidays = [{ id: 'holiday-1', ...body, createdAt: '2026-12-16T00:00:00.000Z', updatedAt: '2026-12-16T00:00:00.000Z' }];
      return route.fulfill({ status: 201, json: holidays[0] });
    }
    if (request.method() === 'PATCH') {
      const body = request.postDataJSON() as { name: string; date: string };
      holidays = holidays.map((holiday) => ({ ...holiday, ...body }));
      return route.fulfill({ json: holidays[0] });
    }
    holidays = [];
    return route.fulfill({ status: 204 });
  });

  await page.goto('/admin/holidays');
  await page.getByLabel('Holiday name').first().fill('Republic Day');
  await page.getByLabel('Date').first().fill('2027-01-26');
  await page.getByLabel('Applies to').selectOption('site-1');
  await page.locator('form.holiday-fields').first().evaluate((form: HTMLFormElement) => { form.requestSubmit(); form.requestSubmit(); });
  await expect(page.locator('main [role=alert]').first()).toBeVisible();
  expect(attempts).toBe(1);
  await expect(page.getByLabel('Holiday name').first()).toHaveValue('Republic Day');
  await expect(page.getByLabel('Date').first()).toHaveValue('2027-01-26');
  await expect(page.getByLabel('Applies to')).toHaveValue('site-1');
  await page.getByRole('button', { name: 'Save holiday' }).click();
  await expect(page.getByLabel('Holiday name').first()).toHaveValue('');
  expect(attempts).toBe(2);
  const row = page.getByRole('row').filter({ hasText: 'Republic Day' });
  await expect(row).toBeVisible();
  await expect(row).toContainText('North site');
  await row.getByRole('button', { name: 'Edit' }).click();
  const editRow = page.getByRole('row').filter({ has: page.locator('input[name="name"]') });
  await editRow.getByLabel('Holiday name').fill('Republic Day observed');
  await editRow.getByRole('button', { name: 'Save holiday' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Republic Day observed' })).toBeVisible();
  await page.getByRole('row').filter({ hasText: 'Republic Day observed' }).getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('row').filter({ hasText: 'Republic Day observed' }).getByRole('button', { name: 'Confirm delete' }).click();
  await expect(page.getByText('No holidays are scheduled. Add one to set a day off.')).toBeVisible();
});
