import { expect, test } from '@playwright/test';

test('Tenant Admin creates a shift and assigns it to an invited employee', async ({ page, baseURL }) => {
  const identity = { userId: 'admin-1', tenantId: 'tenant-1' };
  let shift: Record<string, unknown> | null = null;
  await page.context().addCookies([{ name: 'tt_session', value: 'session', url: baseURL! }]);
  await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { ...identity, sessionId: 'session-1' } }));
  await page.route('**/api/v1/auth/me', (route) => route.fulfill({ json: {
    ...identity, name: 'Asha', email: 'asha@example.test', mfaEnabled: true,
    permissions: ['attendance:configure', 'attendance:read', 'org:read', 'users:read'],
    grants: [{ roleId: 'tenant-admin', roleName: 'Tenant Admin', systemKey: 'TENANT_ADMIN', scope: 'TENANT', scopeId: null, permissions: ['attendance:configure', 'attendance:read', 'org:read', 'users:read'] }],
  } }));
  await page.route('**/api/v1/shifts?**', (route) => route.fulfill({ json: { items: shift ? [shift] : [], nextCursor: null } }));
  await page.route('**/api/v1/shifts', async (route) => {
    const body = route.request().postDataJSON();
    expect(body).toMatchObject({ name: 'Day shift', startTime: '09:00', endTime: '17:00', workingDays: ['MON', 'TUE', 'WED', 'THU', 'FRI'] });
    expect(body.workingDays).toEqual(['MON', 'TUE', 'WED', 'THU', 'FRI']);
    shift = { id: 'shift-1', ...body, overnight: false, durationMinutes: 480, breakMinutes: body.breakMinutes, graceMinutes: body.graceMinutes, overtimeThresholdMinutes: body.overtimeThresholdMinutes, createdAt: '2026-12-16T00:00:00Z', updatedAt: '2026-12-16T00:00:00Z' };
    await route.fulfill({ status: 201, json: shift });
  });
  await page.route('**/api/v1/users?**', (route) => {
    const status = new URL(route.request().url()).searchParams.get('status');
    return route.fulfill({ json: { items: status === 'INVITED' ? [{ id: 'employee-1', name: 'Ravi', employeeCode: 'E-1', status, site: null, team: null }] : [], nextCursor: null } });
  });
  await page.route('**/api/v1/shift-assignments/bulk', async (route) => {
    expect(route.request().postDataJSON()).toMatchObject({ userIds: ['employee-1'], shiftId: 'shift-1' });
    await route.fulfill({ status: 201, json: { createdCount: 1, assignments: [] } });
  });

  await page.goto('/admin/shifts');
  await page.getByLabel('Shift name').fill('Day shift');
  await page.getByLabel('Start time').fill('09:00');
  await page.getByLabel('End time').fill('17:00');
  await page.getByRole('button', { name: 'Save shift' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Shift created.' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Shift' }).selectOption('shift-1');
  await page.getByRole('checkbox', { name: 'Ravi (E-1), Invitation pending' }).check();
  await page.getByRole('button', { name: 'Assign 1 person' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Shift assigned to 1 person.' })).toBeVisible();

  await page.getByRole('button', { name: 'Edit shift' }).click();
  await page.getByLabel('Flexible hours').check();
  await page.getByLabel('Required hours').fill('9');
  await page.getByLabel('Use a check-in window').check();
  await page.getByLabel('Preferred start').fill('07:00');
  await page.getByLabel('Latest start').fill('11:00');
  await page.route('**/api/v1/shifts/shift-1', async (route) => {
    const body = route.request().postDataJSON();
    expect(route.request().method()).toBe('PATCH');
    expect(body).toMatchObject({ flexWindowMinutes: 240, startTime: '07:00', endTime: '16:00' });
    shift = { id: 'shift-1', ...body, durationMinutes: 540 };
    await route.fulfill({ json: shift });
  });
  await page.getByRole('button', { name: 'Save shift' }).click();
  await expect(page.getByText('Flexible · 540 min required', { exact: false })).toBeVisible();

  for (const width of [360, 768, 1280, 2560]) {
    await page.setViewportSize({ width, height: 850 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
});
