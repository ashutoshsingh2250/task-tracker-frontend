import { expect, test } from '@playwright/test';

test('employee admin rejects invalid CSV rows and downloads the error report', async ({ page }) => {
  await page.route('**/api/v1/auth/session', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ userId: 'admin-1', tenantId: 'tenant-1', sessionId: 'session-1' }) }));
  await page.route('**/api/v1/auth/me', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ userId: 'admin-1', tenantId: 'tenant-1', name: 'Admin', email: 'admin@example.test', mfaEnabled: true, permissions: ['users:read', 'users:write'], grants: [] }) }));
  await page.route('**/api/v1/users?**', route => route.fulfill({ json: { items: [
    { view: 'full', id: 'lead-1', name: 'Dev Singh', employeeCode: 'E1', status: 'ACTIVE', site: null, team: null },
    { view: 'full', id: 'lead-2', name: 'Dev Singh', employeeCode: 'E2', status: 'ACTIVE', site: null, team: null },
  ], nextCursor: null } }));
  await page.route('**/api/v1/users', async (route) => {
    if (route.request().method() === 'POST') return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ view: 'full', id: 'new-1', name: 'New Person', email: 'new@example.test', employeeCode: null, status: 'INVITED', site: null, team: null }) });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [], nextCursor: null }) });
  });
  await page.route('**/api/v1/org-tree', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ legalEntities: [{ id: 'entity-1', name: 'North Group', sites: [{ id: 'site-1', name: 'North Site', timezone: 'Asia/Kolkata' }] }], sites: [], departments: [], teams: [] }) }));
  await page.route('**/api/v1/users/directory**', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [], nextCursor: null }) }));
  await page.context().addCookies([{ name: 'tt_session', value: 'session', url: 'http://localhost:3000' }]);
  await page.goto('/admin/users');
  await expect(page.getByRole('heading', { name: 'People', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to Admin' })).toHaveAttribute('href', '/admin');
  await page.getByRole('button', { name: 'Invite person' }).click();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('New Person');
  await page.getByRole('textbox', { name: 'Email', exact: true }).fill('new@example.test');
  await page.getByLabel('Site ID').selectOption('site-1');
  const manager = page.getByRole('combobox', { name: 'Manager', exact: true });
  await expect(manager).toHaveValue('');
  await manager.selectOption({ label: 'Dev Singh (E2)' });
  const invite = page.waitForRequest(request => request.method() === 'POST' && request.url().endsWith('/api/v1/users'));
  await page.getByRole('button', { name: 'Save changes' }).click();
  expect((await invite).postDataJSON().managerId).toBe('lead-2');
  await expect(page.getByRole('status').filter({ hasText: 'Invitation sent. The person was added.' })).toBeVisible();
  await page.route('**/api/v1/users/import/error-report', async (route) => route.fulfill({ status: 200, contentType: 'text/csv', body: 'row,errors\\n2,Invalid email' }));
  await page.route('**/api/v1/users/import/dry-run', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ planId: null, planExpiresAt: null, fileSha256: 'abc', rowCount: 1, errors: [{ row: 2, column: 'email', message: 'Email is invalid' }], plan: [] }) }));
  await page.context().addCookies([{ name: 'tt_session', value: 'session', url: 'http://localhost:3000' }]);
  await page.goto('/admin/users');
  const upload = page.getByLabel('CSV file');
  await upload.setInputFiles({ name: 'large.csv', mimeType: 'text/csv', buffer: Buffer.alloc(2 * 1024 * 1024 + 1) });
  await expect(upload).toHaveAccessibleDescription(/2 MB/);
  await expect(page.getByRole('button', { name: 'Validate CSV' })).toBeDisabled();
  await page.getByLabel('CSV file').setInputFiles({ name: 'people-invalid.csv', mimeType: 'text/csv', buffer: Buffer.from('email,name\\nbad,New Person') });
  const file = page.getByLabel('CSV file');
  await file.focus();
  await expect(file).toBeFocused();
  expect(await file.evaluate(el => el.getBoundingClientRect().width)).toBeLessThanOrEqual(448);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  await file.locator('..').screenshot({ path: test.info().outputPath('csv.png'), scale: 'css' });
  const validateButton = page.getByRole('button', { name: 'Validate CSV' });
  await validateButton.scrollIntoViewIfNeeded();
  const fileBox = await file.boundingBox();
  const templateBox = await page.getByRole('button', { name: 'Download CSV template' }).boundingBox();
  if (page.viewportSize()!.width >= 640) {
    expect(Math.abs(templateBox!.x - fileBox!.x - fileBox!.width - 12)).toBeLessThanOrEqual(1);
  }
  await validateButton.click();
  await expect(page.getByText('Email is invalid')).toBeVisible();
  await expect(page.getByText('Fix the listed rows and validate the file again before applying. No invitations were sent.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Apply import' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Download error report' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'The error report is ready to download.' })).toBeVisible();
});

test('employee admin invites a person', async ({ page }) => {
  await page.route('**/api/v1/auth/session', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ userId: 'admin-1', tenantId: 'tenant-1', sessionId: 'session-1' }) }));
  await page.route('**/api/v1/auth/me', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ userId: 'admin-1', tenantId: 'tenant-1', name: 'Admin', email: 'admin@example.test', mfaEnabled: true, permissions: ['users:read', 'users:write'], grants: [] }) }));
  let attempts = 0;
  let release!: () => void;
  const waiting = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/api/v1/users', async (route) => {
    if (route.request().method() === 'POST' && ++attempts === 1) {
      await waiting;
      return route.fulfill({ status: 503, json: {} });
    }
    if (route.request().method() === 'POST') return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ view: 'full', id: 'new-1', name: 'New Person', email: 'new@example.test', employeeCode: null, status: 'INVITED', site: null, team: null }) });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [], nextCursor: null }) });
  });
  await page.route('**/api/v1/org-tree', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ legalEntities: [{ id: 'entity-1', name: 'North Group', sites: [{ id: 'site-1', name: 'North Site', timezone: 'Asia/Kolkata' }] }], sites: [], departments: [], teams: [] }) }));
  await page.route('**/api/v1/users/directory**', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [], nextCursor: null }) }));
  await page.context().addCookies([{ name: 'tt_session', value: 'session', url: 'http://localhost:3000' }]);
  await page.goto('/admin/users');
  await expect(page.getByRole('heading', { name: 'People', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to Admin' })).toHaveAttribute('href', '/admin');
  await page.getByRole('button', { name: 'Invite person' }).click();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('New Person');
  const email = page.locator('input[name=email]');
  await email.fill('invalid');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(email).toBeFocused();
  await expect(email).toHaveAccessibleDescription(/email/i);
  await email.fill('new@example.test');
  await page.getByLabel('Site ID').selectOption('site-1');
  await page.locator('form:has(#user-form-title)').evaluate((form: HTMLFormElement) => { form.requestSubmit(); form.requestSubmit(); });
  await expect.poll(() => attempts).toBe(1);
  await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(email).toBeVisible();
  release();
  await expect(page.locator('form:has(#user-form-title) [role=alert]')).toBeVisible();
  await expect(email).toHaveValue('new@example.test');
  await expect(page.getByLabel('Site ID')).toHaveValue('site-1');
  expect(attempts).toBe(1);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Invitation sent. The person was added.' })).toBeVisible();
});

test('employee admin validates and applies a CSV import', async ({ page }) => {
  await page.route('**/api/v1/auth/session', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ userId: 'admin-1', tenantId: 'tenant-1', sessionId: 'session-1' }) }));
  await page.route('**/api/v1/auth/me', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ userId: 'admin-1', tenantId: 'tenant-1', name: 'Admin', email: 'admin@example.test', mfaEnabled: true, permissions: ['users:read', 'users:write'], grants: [] }) }));
  await page.route('**/api/v1/users', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [], nextCursor: null }) }));
  await page.route('**/api/v1/org-tree', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ legalEntities: [], sites: [], departments: [], teams: [] }) }));
  await page.route('**/api/v1/users/import/dry-run', async (route) => {
    expect(route.request().method()).toBe('POST');
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ planId: 'plan-1', planExpiresAt: '2026-12-14T00:00:00Z', fileSha256: 'abc', rowCount: 1, errors: [], plan: [{ row: 2, email: 'new@example.test', name: 'New Person', site: null, department: null, team: null, manager: null }] }) });
  });
  await page.route('**/api/v1/users/import/apply', async (route) => {
    expect(route.request().method()).toBe('POST');
    return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ planId: 'plan-1', createdCount: 1, userIds: ['new-1'] }) });
  });
  await page.context().addCookies([{ name: 'tt_session', value: 'session', url: 'http://localhost:3000' }]);
  await page.goto('/admin/users');
  await page.getByLabel('CSV file').setInputFiles({ name: 'people.csv', mimeType: 'text/csv', buffer: Buffer.from('email,name\nnew@example.test,New Person') });
  const validateButton = page.getByRole('button', { name: 'Validate CSV' });
  await validateButton.scrollIntoViewIfNeeded();
  await validateButton.click();
  await expect(page.getByText('All 1 rows are valid. Applying will invite every person in this file.')).toBeVisible();
  const applyButton = page.getByRole('button', { name: 'Apply import' });
  await applyButton.scrollIntoViewIfNeeded();
  await applyButton.click();
  await expect(page.getByRole('status').filter({ hasText: '1 people added and invited.' })).toBeVisible();
});

test('people keep placement beside the name and a rejected deactivation keeps the reassignment', async ({ page, isMobile }) => {
  const asha = { view: 'full', id: 'user-1', name: 'Asha Rao', email: 'asha@example.test', employeeCode: 'EMP-1', status: 'ACTIVE', site: { id: 'site-1', name: 'North Site' }, team: { id: 'team-1', name: 'Morning' }, department: { id: 'dept-1', name: 'Operations' }, manager: null };
  const ravi = { view: 'limited', id: 'user-2', name: 'Ravi Kumar', employeeCode: null, status: 'ACTIVE', site: { id: 'site-2', name: 'South Site' }, team: null };
  const meera = { view: 'full', id: 'user-3', name: 'Meera Das', email: 'meera@example.test', employeeCode: null, status: 'ACTIVE', site: null, team: null, department: null, manager: null };
  await page.route('**/api/v1/auth/session', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ userId: 'admin-1', tenantId: 'tenant-1', sessionId: 'session-1' }) }));
  await page.route('**/api/v1/auth/me', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ userId: 'admin-1', tenantId: 'tenant-1', name: 'Admin', email: 'admin@example.test', mfaEnabled: true, permissions: ['users:read', 'users:write'], grants: [] }) }));
  await page.route('**/api/v1/users**', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/deactivate')) return route.fulfill({ status: 409, contentType: 'application/problem+json', body: JSON.stringify({ type: 'about:blank', title: 'Conflict', status: 409, detail: 'Reassign direct reports before deactivation.' }) });
    if (url.searchParams.get('status') === 'ACTIVE') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [asha, meera], nextCursor: null }) });
    if (url.searchParams.get('cursor')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [meera], nextCursor: null }) });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [asha, ravi], nextCursor: 'cursor-2' }) });
  });
  await page.context().addCookies([{ name: 'tt_session', value: 'session', url: 'http://localhost:3000' }]);
  await page.goto('/admin/users');
  const ashaRow = page.getByRole('row', { name: /Asha Rao/ });
  await expect(ashaRow.getByText('asha@example.test')).toBeVisible();
  await expect(ashaRow.getByText('North Site · Operations · Morning')).toBeVisible();
  await expect(ashaRow.getByText('Active')).toBeVisible();
  await expect(page.getByRole('row', { name: /Ravi Kumar/ }).getByText('Limited profile')).toBeVisible();
  await expect(page.getByText('hidden@example.test')).toHaveCount(0);
  if (isMobile) await expect(page.getByRole('columnheader', { name: 'Placement' })).toBeHidden();
  else await expect(page.getByRole('columnheader', { name: 'Placement' })).toBeVisible();
  const width = page.viewportSize()?.width ?? 0;
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  await page.getByRole('button', { name: 'More results are available. Refine your search to narrow the list.' }).click();
  await expect(page.getByRole('row', { name: /Meera Das/ })).toBeVisible();
  const activeCandidates = page.waitForResponse((response) => response.url().includes('status=ACTIVE'));
  await ashaRow.getByRole('button', { name: 'Deactivate' }).click();
  await activeCandidates;
  const reports = page.getByLabel('New manager for direct reports, optional');
  await reports.fill('user-3');
  await page.getByRole('dialog').getByRole('button', { name: 'Deactivate' }).click();
  await expect(page.getByText('Reassign direct reports before deactivation.')).toBeVisible();
  await expect(reports).toHaveValue('user-3');
});
