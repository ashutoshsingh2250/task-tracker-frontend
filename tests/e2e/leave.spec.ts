import { expect, test, type Page } from '@playwright/test';
import type { LeaveRequestResponse, LeaveTypeResponse } from '../../lib/api/generated/types.gen';

const type: LeaveTypeResponse = {
  id: 'annual', name: 'Annual leave', code: 'AL', accrual: 'YEARLY', accrualDays: 12,
  allowHalfDay: true, requiresHrApproval: true, active: true, createdAt: '', updatedAt: '',
};
const request: LeaveRequestResponse = {
  id: 'request-1', userId: 'employee-1', leaveType: { name: type.name, code: type.code, active: true },
  startDate: '2026-12-22', endDate: '2026-12-22', startDayPart: 'FIRST_HALF', endDayPart: 'FIRST_HALF',
  days: 0.5, reason: 'Family visit', status: 'PENDING', stage: 'MANAGER', decidedById: null, decidedAt: null,
  decisionNote: null, createdAt: '', updatedAt: '',
};

async function login(page: Page, baseURL: string, permissions: string[], systemKey?: string) {
  const identity = { userId: systemKey ? 'reviewer-1' : request.userId, tenantId: 'tenant-1' };
  await page.context().addCookies([{ name: 'tt_session', value: 'session', url: baseURL }]);
  await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { ...identity, sessionId: 'session-1' } }));
  await page.route('**/api/v1/auth/me', (route) => route.fulfill({
    json: { ...identity, name: 'Asha', mfaEnabled: true, permissions, grants: systemKey ? [{ systemKey, scope: 'TENANT', permissions }] : [] },
  }));
  await page.route('**/api/v1/leave/types', (route) => route.fulfill({ json: [type] }));
  await page.route('**/api/v1/leave/types?includeInactive=true', (route) => route.fulfill({ json: [type] }));
  await page.route('**/api/v1/users/directory**', (route) => route.fulfill({ json: { items: [{ id: 'employee-1', name: 'Dev Singh' }], nextCursor: null } }));
  await page.route('**/api/v1/leave/calendar', (route) => route.fulfill({ json: { from: '2026-01-01', to: '2026-12-31', users: [] } }));
  await page.route('**/api/v1/leave/balances/mine', (route) => route.fulfill({ json: { items: [{
    userId: identity.userId, leaveTypeId: type.id, year: 2026, leaveType: request.leaveType,
    balanceDays: 12, usedDays: 2, availableDays: 10, creditedDays: 12, manualDays: 0,
  }], nextCursor: null } }));
}

test('Today and Leave use the same personal balance and an employee can submit and cancel a half day', async ({ page, baseURL }) => {
  await login(page, baseURL!, ['leave:read']);
  let saved: LeaveRequestResponse[] = [];
  let pendingReads = 0;
  await page.route('**/api/v1/leave/requests/pending', (route) => {
    pendingReads++;
    return route.fulfill({ json: { items: [], nextCursor: null } });
  });
  await page.route('**/api/v1/reports/today', (route) => route.fulfill({ json: {
    date: '2026-12-14', asOf: '2026-12-14T08:00:00Z', punchState: null, punchSession: { open: false, startedAt: null }, flaggedCount: 0, dueTasks: [],
    leave: [{ type: 'Annual leave', remaining: 99 }],
  } }));
  await page.route('**/api/v1/users/me/context', (route) => route.fulfill({ json: { site: null, team: null, managerName: null, geofences: [] } }));
  await page.route('**/api/v1/leave/requests/mine', (route) => route.fulfill({ json: { items: saved, nextCursor: null } }));
  await page.route('**/api/v1/leave/requests', async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      leaveTypeId: 'annual', startDate: '2026-12-22', startDayPart: 'FIRST_HALF', reason: 'Family visit',
    });
    saved = [request];
    await route.fulfill({ status: 201, json: request });
  });
  await page.route('**/api/v1/leave/requests/request-1/cancel', async (route) => {
    expect(route.request().postDataJSON()).toEqual({ note: 'Plans changed' });
    saved = [{ ...request, status: 'CANCELLED', decisionNote: 'Plans changed' }];
    await route.fulfill({ json: { request: saved[0] } });
  });

  await page.goto('/today');
  await expect(page.getByText('10 days available')).toBeVisible();
  await page.getByRole('link', { name: 'View leave' }).click();
  await expect(page.getByRole('cell', { name: '10', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Request leave', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('combobox', { name: 'Leave type', exact: true }).selectOption(type.id);
  const dates = page.getByRole('dialog').locator('input[type=date]');
  const start = dates.first();
  const end = dates.last();
  await start.fill('2026-12-23');
  await end.fill('2026-12-22');
  await page.getByRole('button', { name: 'Submit request' }).click();
  await expect(end).toBeFocused();
  await expect(end).toHaveAccessibleDescription(/2026-12-23/);
  await start.fill('2026-12-22');
  await expect(end).toHaveValue('2026-12-22');
  await expect(end).not.toHaveAttribute('aria-invalid', 'true');
  await expect(end).toHaveAccessibleDescription('');
  await page.getByRole('combobox', { name: 'Day part', exact: true }).selectOption('FIRST_HALF');
  await page.getByLabel('Reason (optional)').fill('Family visit');
  await page.getByRole('button', { name: 'Submit request' }).click();
  await expect(page.getByText('Leave request submitted.')).toBeVisible();
  await expect(page.getByText('Waiting for manager approval')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel request' }).click();
  await page.getByLabel('Note (optional)').fill('Plans changed');
  await page.getByRole('button', { name: 'Confirm cancellation' }).click();
  await expect(page.getByText('Cancelled', { exact: true })).toBeVisible();
  await expect(page.getByText('Decision note: Plans changed')).toBeVisible();
  expect(pendingReads).toBe(0);
});

test('a manager advances a pending request to HR and sees the updated stage', async ({ page, baseURL }) => {
  await login(page, baseURL!, ['leave:read', 'leave:approve'], 'MANAGER');
  let attempts = 0;
  let pending = request;
  await page.route('**/api/v1/leave/requests/mine', (route) => route.fulfill({ json: { items: [], nextCursor: null } }));
  await page.route('**/api/v1/leave/requests/pending', (route) => route.fulfill({ json: { items: [{
    requester: { id: request.userId, name: 'Dev Singh', employeeCode: null, managerId: 'reviewer-1' }, request: pending,
  }], nextCursor: null } }));
  await page.route('**/api/v1/leave/requests/request-1/approve', async (route) => {
    expect(route.request().postDataJSON()).toEqual({ note: 'Coverage arranged' });
    if (++attempts === 1) return route.fulfill({ status: 503, json: {} });
    pending = { ...request, stage: 'HR', decisionNote: 'Coverage arranged' };
    await route.fulfill({ json: { request: pending } });
  });

  await page.goto('/leave');
  await page.getByRole('button', { name: 'Reviews', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Dev Singh' })).toBeVisible();
  await page.getByRole('button', { name: 'Approve', exact: true }).click();
  await page.getByLabel('Note (optional)').fill('Coverage arranged');
  await page.locator('dialog form').evaluate((form: HTMLFormElement) => { form.requestSubmit(); form.requestSubmit(); });
  await expect(page.locator('dialog [role=alert]')).toBeVisible();
  await expect(page.getByLabel('Note (optional)')).toHaveValue('Coverage arranged');
  expect(attempts).toBe(1);
  await page.getByRole('button', { name: 'Confirm approval' }).click();
  await expect(page.getByText('Request approved and sent to HR.')).toBeVisible();
  expect(attempts).toBe(2);
  await expect(page.getByText('Waiting for HR approval')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0);
});

test('a tenant administrator can add the first leave type without leaving the workflow', async ({ page, baseURL }) => {
  await login(page, baseURL!, ['leave:read', 'settings:write'], 'TENANT_ADMIN');
  let types: LeaveTypeResponse[] = [];
  await page.route('**/api/v1/leave/requests/mine', (route) => route.fulfill({ json: { items: [], nextCursor: null } }));
  await page.route('**/api/v1/leave/types', async (route) => {
    if (route.request().method() === 'POST') {
      expect(route.request().postDataJSON()).toEqual({
        name: 'Annual leave', code: 'AL', accrual: 'YEARLY', accrualDays: 12, allowHalfDay: true, requiresHrApproval: false,
      });
      types = [{ ...type, requiresHrApproval: false }];
      await route.fulfill({ status: 201, json: types[0] });
      return;
    }
    await route.fulfill({ json: types });
  });
  await page.route('**/api/v1/leave/types?includeInactive=true', (route) => route.fulfill({ json: types }));

  await page.goto('/leave');
  await expect(page.getByText('Add a leave type before employees can request leave.')).toBeVisible();
  await page.getByText('Add a leave type', { exact: true }).click();
  await page.getByLabel('Name', { exact: true }).fill('Annual leave');
  await page.getByLabel('Code', { exact: true }).fill('AL');
  await page.getByLabel('Days credited per period').fill('12');
  await page.getByRole('button', { name: 'Save leave type' }).click();
  await expect(page.getByText('Leave type added.')).toBeVisible();
  await page.getByRole('button', { name: 'Request leave', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Leave type', exact: true }).getByRole('option', { name: 'Annual leave' })).toBeAttached();
});

test('tenant admin manages approved leave visibility, balances, and leave type lifecycle', async ({ page, baseURL }) => {
  await login(page, baseURL!, ['leave:read', 'leave:approve', 'settings:write'], 'TENANT_ADMIN');
  let currentType = type;
  let manualDays = 0;
  await page.route('**/api/v1/leave/types?includeInactive=true', (route) => route.fulfill({ json: [currentType] }));
  await page.route('**/api/v1/leave/calendar', (route) => route.fulfill({ json: {
    from: '2026-01-01', to: '2026-12-31', users: [{ userId: 'employee-1', leaves: [{ id: 'approved-1', startDate: '2026-12-22', endDate: '2026-12-22', startDayPart: 'FIRST_HALF', endDayPart: 'FIRST_HALF' }] }],
  } }));
  await page.route('**/api/v1/leave/requests/mine', (route) => route.fulfill({ json: { items: [], nextCursor: null } }));
  await page.route('**/api/v1/leave/requests/pending', (route) => route.fulfill({ json: { items: [], nextCursor: null } }));
  let adjustmentPosts = 0;
  await page.route('**/api/v1/leave/balances/employee-1**', async (route) => {
    if (route.request().method() === 'POST') {
      adjustmentPosts += 1;
      expect(route.request().postDataJSON()).toEqual({ leaveTypeId: 'annual', year: 2026, days: 2, note: 'Correction' });
      manualDays += 2;
      await route.fulfill({ json: { userId: 'employee-1', leaveTypeId: 'annual', year: 2026, balanceDays: 14, usedDays: 2, availableDays: 12, creditedDays: 12, manualDays, leaveType: { name: type.name } } });
      return;
    }
    await route.fulfill({ json: { items: [{ userId: 'employee-1', leaveTypeId: 'annual', year: 2026, balanceDays: 12 + manualDays, usedDays: 2, availableDays: 10 + manualDays, creditedDays: 12, manualDays, leaveType: { name: type.name } }], nextCursor: null } });
  });
  await page.route('**/api/v1/leave/types/annual', async (route) => {
    if (route.request().method() === 'PATCH') {
      expect(route.request().postDataJSON()).toEqual({ name: 'Annual leave updated', code: 'AL', accrual: 'YEARLY', accrualDays: 12, allowHalfDay: true, requiresHrApproval: true });
      currentType = { ...type, name: 'Annual leave updated' };
      await route.fulfill({ json: currentType });
      return;
    }
    if (route.request().method() === 'DELETE') {
      currentType = { ...currentType, active: false };
      await route.fulfill({ json: currentType });
    }
  });

  await page.goto('/leave');
  await page.getByRole('button', { name: 'Calendar', exact: true }).click();
  const calendar = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Team leave calendar' }) });
  await expect(page.getByRole('heading', { name: 'Team leave calendar' })).toBeVisible();
  await expect(page.getByText('Leave types and reasons stay private.')).toBeVisible();
  await expect(calendar.getByText('Dec 22, 2026 · First half')).toBeVisible();
  await expect(calendar).not.toContainText('Annual leave');
  await expect(calendar).not.toContainText('Family visit');
  await page.getByRole('button', { name: 'Administration', exact: true }).click();
  const adjustments = page.getByRole('region', { name: 'Adjust leave balances' });
  await adjustments.getByRole('combobox').selectOption('employee-1');
  await expect(adjustments.getByRole('cell', { name: '10', exact: true })).toBeVisible();
  await page.getByLabel('Days to add or remove').fill('2');
  await page.getByLabel('Adjustment note (optional)').fill('Correction');
  await page.getByRole('button', { name: 'Save adjustment' }).click();
  await expect(page.getByText('Dev Singh · 2026 · Annual leave · +2')).toBeVisible();
  expect(adjustmentPosts).toBe(0);
  await page.getByRole('button', { name: 'Confirm adjustment' }).click();
  await expect(page.getByText('Leave balance adjusted.')).toBeVisible();
  expect(adjustmentPosts).toBe(1);
  await expect(adjustments.getByRole('cell', { name: '12', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Edit type' }).click();
  await page.getByLabel('Name', { exact: true }).last().fill('Annual leave updated');
  await page.getByRole('button', { name: 'Save leave type' }).last().click();
  await expect(page.getByText('Leave type updated.')).toBeVisible();
  await page.getByRole('button', { name: 'Deactivate type' }).click();
  await page.getByRole('button', { name: 'Confirm deactivation' }).click();
  await expect(page.getByText('Leave type deactivated.')).toBeVisible();
  await expect(page.getByText('(inactive)')).toBeVisible();
});

test('the directory second page loads and a failed adjustment can be retried once', async ({ page, baseURL }) => {
  await login(page, baseURL!, ['leave:read', 'leave:approve'], 'TENANT_ADMIN');
  let posts = 0;
  await page.route('**/api/v1/users/directory**', (route) => {
    const cursor = new URL(route.request().url()).searchParams.get('cursor');
    if (cursor === 'page-2') return route.fulfill({ json: { items: [{ id: 'employee-2', name: 'Meera Das' }], nextCursor: null } });
    return route.fulfill({ json: { items: [{ id: 'employee-1', name: 'Dev Singh' }], nextCursor: 'page-2' } });
  });
  await page.route('**/api/v1/leave/requests/mine', (route) => route.fulfill({ json: { items: [], nextCursor: null } }));
  await page.route('**/api/v1/leave/requests/pending', (route) => route.fulfill({ json: { items: [], nextCursor: null } }));
  await page.route('**/api/v1/leave/balances/employee-1**', async (route) => {
    if (route.request().method() === 'POST') {
      posts += 1;
      if (posts === 1) return route.fulfill({ status: 500, contentType: 'application/problem+json', body: JSON.stringify({ type: 'about:blank', title: 'Error' }) });
      return route.fulfill({ json: { userId: 'employee-1', leaveTypeId: 'annual', year: 2026, balanceDays: 14, usedDays: 2, availableDays: 12, creditedDays: 12, manualDays: 2, leaveType: { name: type.name } } });
    }
    return route.fulfill({ json: { items: [], nextCursor: null } });
  });
  await page.route('**/api/v1/leave/balances/employee-2**', (route) => route.fulfill({ json: { items: [], nextCursor: null } }));

  await page.goto('/leave');
  await page.getByRole('button', { name: 'Administration', exact: true }).click();
  await page.getByRole('button', { name: 'Load more people' }).click();
  await expect(page.getByRole('option', { name: 'Meera Das' })).toBeAttached();
  const adjustments = page.getByRole('region', { name: 'Adjust leave balances' });
  const person = adjustments.getByRole('combobox', { name: 'Person' });
  await person.selectOption('employee-1');
  await page.getByLabel('Days to add or remove').fill('2');
  await page.getByRole('button', { name: 'Save adjustment' }).click();
  await page.getByRole('button', { name: 'Confirm adjustment' }).click();
  await expect(adjustments.getByRole('alert')).toContainText('could not be completed');
  await expect(page.getByLabel('Days to add or remove')).toHaveValue('2');
  await person.selectOption('employee-2');
  await expect(adjustments.getByRole('alert')).toHaveCount(0);
  await person.selectOption('employee-1');
  await expect(page.getByLabel('Days to add or remove')).toHaveValue('2');
  await page.getByRole('button', { name: 'Save adjustment' }).click();
  await page.getByRole('button', { name: 'Confirm adjustment' }).click();
  await expect(page.getByText('Leave balance adjusted.')).toBeVisible();
  expect(posts).toBe(2);
});
