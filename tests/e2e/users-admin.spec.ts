import { expect, test } from '@playwright/test';

test('employee admin rejects invalid CSV rows and downloads the error report', async ({ page }) => {
  await page.route('**/api/v1/auth/session', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ userId: 'admin-1', tenantId: 'tenant-1', sessionId: 'session-1' }) }));
  await page.route('**/api/v1/auth/me', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ userId: 'admin-1', tenantId: 'tenant-1', name: 'Admin', email: 'admin@example.test', mfaEnabled: true, permissions: ['users:read', 'users:write'], grants: [] }) }));
  await page.route('**/api/v1/users', async (route) => {
    if (route.request().method() === 'POST') return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ view: 'full', id: 'new-1', name: 'New Person', email: 'new@example.test', employeeCode: null, status: 'INVITED', site: null, team: null }) });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [], nextCursor: null }) });
  });
  await page.route('**/api/v1/org-tree', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ legalEntities: [{ id: 'entity-1', name: 'North Group', sites: [{ id: 'site-1', name: 'North Site', timezone: 'Asia/Kolkata' }] }], sites: [], departments: [], teams: [] }) }));
  await page.route('**/api/v1/users/directory**', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [], nextCursor: null }) }));
  await page.context().addCookies([{ name: 'tt_session', value: 'session', url: 'http://localhost:3000' }]);
  await page.goto('/admin/users');
  await expect(page.getByRole('heading', { name: 'People', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to workspace settings' })).toHaveAttribute('href', '/admin');
  await page.getByRole('button', { name: 'Invite person' }).click();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('New Person');
  await page.getByRole('textbox', { name: 'Email', exact: true }).fill('new@example.test');
  await page.getByLabel('Site ID').selectOption('site-1');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Invitation sent. The person was added.' })).toBeVisible();
  await page.route('**/api/v1/users/import/error-report', async (route) => route.fulfill({ status: 200, contentType: 'text/csv', body: 'row,errors\\n2,Invalid email' }));
  await page.route('**/api/v1/users/import/dry-run', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ planId: null, planExpiresAt: null, fileSha256: 'abc', rowCount: 1, errors: [{ row: 2, column: 'email', message: 'Email is invalid' }], plan: [] }) }));
  await page.context().addCookies([{ name: 'tt_session', value: 'session', url: 'http://localhost:3000' }]);
  await page.goto('/admin/users');
  await page.getByLabel('CSV file').setInputFiles({ name: 'people-invalid.csv', mimeType: 'text/csv', buffer: Buffer.from('email,name\\nbad,New Person') });
  const validateButton = page.getByRole('button', { name: 'Validate CSV' });
  await validateButton.scrollIntoViewIfNeeded();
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
  await page.route('**/api/v1/users', async (route) => {
    if (route.request().method() === 'POST') return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ view: 'full', id: 'new-1', name: 'New Person', email: 'new@example.test', employeeCode: null, status: 'INVITED', site: null, team: null }) });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [], nextCursor: null }) });
  });
  await page.route('**/api/v1/org-tree', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ legalEntities: [{ id: 'entity-1', name: 'North Group', sites: [{ id: 'site-1', name: 'North Site', timezone: 'Asia/Kolkata' }] }], sites: [], departments: [], teams: [] }) }));
  await page.route('**/api/v1/users/directory**', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [], nextCursor: null }) }));
  await page.context().addCookies([{ name: 'tt_session', value: 'session', url: 'http://localhost:3000' }]);
  await page.goto('/admin/users');
  await expect(page.getByRole('heading', { name: 'People', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to workspace settings' })).toHaveAttribute('href', '/admin');
  await page.getByRole('button', { name: 'Invite person' }).click();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('New Person');
  await page.getByRole('textbox', { name: 'Email', exact: true }).fill('new@example.test');
  await page.getByLabel('Site ID').selectOption('site-1');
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
