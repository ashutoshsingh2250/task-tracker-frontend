import { expect, test, type Page } from '@playwright/test';
import type { TimeEntryResponse, WeekResponse } from '../../lib/api/generated/types.gen';

const current = '2026-12-14';
const past = '2026-12-07';
const task = { id: 'task-1', title: 'Inspect the packing line' };

function draft(workDate: string, minutes: number): TimeEntryResponse {
  return {
    id: 'entry-1', workDate, taskId: null, task: null, minutes, note: null,
    status: 'DRAFT', submittedAt: null, approvedById: null, approvedAt: null, createdAt: '', updatedAt: '',
  };
}

async function login(page: Page, baseURL: string, permissions: string[]) {
  const identity = { userId: 'staff-1', tenantId: 'tenant-1' };
  await page.context().addCookies([{ name: 'tt_session', value: 'session', url: baseURL }]);
  await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { ...identity, sessionId: 'session-1' } }));
  await page.route('**/api/v1/auth/me', (route) => route.fulfill({ json: {
    ...identity, name: 'Asha', mfaEnabled: true, permissions, grants: [],
  } }));
}

test('logs, edits, removes and submits time against the selected past week', async ({ page, baseURL }) => {
  await login(page, baseURL!, ['timesheets:read', 'tasks:read']);
  let entries: TimeEntryResponse[] = [];
  await page.route('**/api/v1/tasks?**', (route) => route.fulfill({ json: { items: [task], nextCursor: null } }));
  await page.route('**/api/v1/timesheets/week**', (route) => {
    const week = new URL(route.request().url()).searchParams.get('week') ?? current;
    const row = week === past ? entries[0] : undefined;
    const response: WeekResponse = {
      week, entries: row ? [row] : [], totalMinutes: row?.minutes ?? 0, overruns: row ? [row.workDate] : [],
      days: row ? [{ date: row.workDate, loggedMinutes: row.minutes, workedMinutes: 30, toleranceMinutes: 30, exceeds: true }] : [],
    };
    return route.fulfill({ json: response });
  });
  await page.route('**/api/v1/time-entries', (route) => {
    const body = route.request().postDataJSON();
    expect(body).toEqual({ workDate: past, taskId: task.id, minutes: 120, note: 'Inspected guards' });
    const entry = { ...draft(past, body.minutes), task, note: body.note };
    entries = [entry];
    return route.fulfill({ json: entry, status: 201 });
  });
  await page.route('**/api/v1/time-entries/entry-1', (route) => {
    if (route.request().method() === 'DELETE') {
      entries = [];
      return route.fulfill({ status: 204 });
    }
    const body = route.request().postDataJSON();
    expect(body).toEqual({ minutes: 90, note: 'Inspected guards' });
    entries = [{ ...entries[0], minutes: body.minutes }];
    return route.fulfill({ json: entries[0] });
  });
  await page.route('**/api/v1/timesheets/submit', (route) => {
    expect(new URL(route.request().url()).search).toBe('');
    expect(route.request().postDataJSON()).toEqual({ week: past });
    entries = entries.map((entry) => ({ ...entry, status: 'SUBMITTED' }));
    return route.fulfill({ json: { week: past, status: 'SUBMITTED', entryCount: 1, minutesTotal: 120 } });
  });

  await page.goto('/timesheets');
  await page.getByRole('button', { name: 'Previous week' }).click();
  const monday = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Monday, December 7, 2026' }) });
  async function addEntry() {
    await monday.getByRole('button', { name: 'Add entry' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('dialog').getByLabel('Minutes', { exact: true }).fill('120');
    await page.getByRole('dialog').getByRole('combobox', { name: 'Task (optional)' }).selectOption(task.id);
    await page.getByRole('dialog').getByLabel('Note (optional)').fill('Inspected guards');
    await page.getByRole('dialog').getByRole('button', { name: 'Save entry' }).click();
    await expect(monday.getByText(/Inspect the packing line, 120 minutes/)).toBeVisible();
  }

  await addEntry();
  await expect(monday.getByText(/You logged 120 minutes and worked 30 minutes/)).toBeVisible();
  await monday.getByRole('button', { name: 'Edit entry' }).click();
  await page.getByRole('dialog').getByLabel('Minutes', { exact: true }).fill('90');
  await page.getByRole('dialog').getByRole('button', { name: 'Save entry' }).click();
  await expect(monday.getByText(/Inspect the packing line, 90 minutes/)).toBeVisible();
  await monday.getByRole('button', { name: 'Remove entry' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm removal' }).click();
  await expect(monday.getByText('No time logged.')).toBeVisible();
  await addEntry();
  await page.getByRole('button', { name: 'Submit week' }).click();
  await expect(page.getByText('Timesheet submitted.')).toBeVisible();
  await expect(monday.getByText(/Inspect the packing line, 120 minutes/)).toBeVisible();
  await expect(monday.getByText('Submitted', { exact: true })).toBeVisible();
  await expect(monday.getByRole('button', { name: 'Edit entry' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Timesheets to review' })).toHaveCount(0);
});

test('a manager reviews a submitted week using the Monday of the entry dates', async ({ page, baseURL }) => {
  await login(page, baseURL!, ['timesheets:read', 'timesheets:approve']);
  let pending = true;
  await page.route('**/api/v1/timesheets/week**', (route) => route.fulfill({ json: { week: current, entries: [], totalMinutes: 0, days: [], overruns: [] } }));
  await page.route('**/api/v1/timesheets/pending?**', (route) => route.fulfill({ json: { items: pending ? [
    { entry: { ...draft('2026-12-13', 40), status: 'SUBMITTED' }, requester: { id: 'staff-2', name: 'Dev Singh' } },
  ] : [], nextCursor: null } }));
  await page.route('**/api/v1/timesheets/staff-2/reject', (route) => {
    expect(route.request().postDataJSON()).toEqual({ week: past });
    pending = false;
    return route.fulfill({ json: { week: past, status: 'REJECTED', entryCount: 1, minutesTotal: 40 } });
  });
  await page.goto('/timesheets');
  await expect(page.getByRole('heading', { name: 'Dev Singh' })).toBeVisible();
  await page.getByRole('button', { name: 'Reject week' }).click();
  await page.getByRole('button', { name: 'Confirm rejection' }).click();
  await expect(page.getByText('Timesheet returned to the employee.')).toBeVisible();
  await expect(page.getByText('No timesheets are waiting for review.')).toBeVisible();
});
