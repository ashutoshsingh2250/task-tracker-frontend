import { expect, test, type Page } from '@playwright/test';

test('old More bookmarks redirect to Today without segment errors', async ({ page, baseURL }) => {
  // Playwright routing disables browser caching and can bypass Next.js validation.
  await page.context().addCookies([{ name: 'tt_session', value: 'session', url: baseURL! }]);
  await page.addInitScript(() => {
    const originalFetch = window.fetch;
    window.fetch = (input, init) => {
      const path = new URL(input instanceof Request ? input.url : input, location.href).pathname;
      const identity = { userId: 'user-1', tenantId: 'tenant-1' };
      if (path === '/api/v1/auth/session') return Promise.resolve(Response.json({ ...identity, sessionId: 'session-1' }));
      if (path === '/api/v1/auth/me') return Promise.resolve(Response.json({ ...identity, name: 'Asha', permissions: [], grants: [] }));
      return originalFetch(input, init);
    };
  });
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && message.text().includes('dropped from rendering')) errors.push(message.text());
  });
  await page.goto('/more');
  await expect(page).toHaveURL(/\/today$/);
  expect(errors).toEqual([]);
});

for (const retry of [false, true]) {
  test(retry ? 'retry location submits a fresh precise reading' : 'coarse punch waits for confirmation and submits the measured accuracy once', async ({ page, baseURL, context }) => {
    await mockWorkspace(page, baseURL!);
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: 19.295342, longitude: 72.849973, accuracy: 1000 });
    await page.route('**/api/v1/users/me/context', (route) => route.fulfill({ json: {
      site: { id: 'site-1', name: 'Salasar Anjani', timezone: 'Asia/Kolkata' },
      geofences: [{ center: { lat: 19.295342, lng: 72.849973 }, radiusM: 500 }],
    } }));
    const submissions: number[] = [];
    await page.route('**/api/v1/attendance/punch', (route) => {
      submissions.push(route.request().postDataJSON().accuracyM);
      return route.fulfill({ json: { punch: { type: 'IN', serverTime: new Date().toISOString(), status: 'FLAGGED', flags: ['LOW_ACCURACY'] }, day: { workDate: '2026-12-14', status: 'INCOMPLETE', workedMinutes: 0, firstIn: new Date().toISOString(), lastOut: null }, punchSession: { open: true, startedAt: new Date().toISOString() }, replayed: false } });
    });
    await page.goto('/today');
    await page.getByRole('button', { name: 'Check in', exact: true }).click();
    const slider = page.getByRole('slider', { name: 'Check in' });
    for (let i = 0; i < 10; i++) await slider.press('ArrowRight');
    await slider.press('Enter');
    await expect(page.getByText(/Your device estimates your location within 1,?000 m/)).toBeVisible({ timeout: 15000 });
    expect(submissions).toEqual([]);
    if (retry) {
      await context.setGeolocation({ latitude: 19.295342, longitude: 72.849973, accuracy: 100 });
      await page.getByRole('button', { name: 'Retry location' }).click();
    } else {
      await page.getByRole('button', { name: 'Submit for review' }).click();
    }
    await expect.poll(() => submissions).toEqual([retry ? 100 : 1000]);
  });
}

async function mockWorkspace(page: Page, baseURL: string, permissions: string[] = [], grants: unknown[] = [], completeSetup = false, mfaEnabled = true) {
  const identity = { userId: 'user-1', tenantId: 'tenant-1' };
  await page.context().addCookies([{ name: 'tt_session', value: 'session', url: baseURL }]);
  await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: { ...identity, sessionId: 'session-1' } }));
  await page.route('**/api/v1/auth/me', (route) => route.fulfill({ json: { ...identity, name: 'Asha', tenantName: 'Northwind Works', mfaEnabled, permissions, grants } }));
  await page.route('**/api/v1/notifications**', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/v1/notifications/preferences', (route) => route.fulfill({ json: { email: true, push: false } }));
  await page.route('**/api/v1/notifications/push/config', (route) => route.fulfill({ json: { enabled: false } }));
  await page.route('**/api/v1/tasks?**', (route) => route.fulfill({ json: { items: [], nextCursor: null } }));
  await page.route('**/api/v1/tasks/board**', (route) => route.fulfill({ json: { columns: [] } }));
  await page.route('**/api/v1/reports/today', (route) => route.fulfill({ json: {
    asOf: '2026-12-14T08:00:00.000Z', date: '2026-12-14', accuracyThresholdM: 100, punchState: null, punchSession: { open: false, startedAt: null }, flaggedCount: 0, dueTasks: [], leave: [],
  } }));
  await page.route('**/api/v1/attendance/me/schedule', (route) => route.fulfill({ json: {
    workDate: '2026-12-14', timezone: 'UTC',
    shift: { id: 'shift-1', name: 'Day shift', startTime: '09:00', endTime: '17:00', breakMinutes: 30, graceMinutes: 10, workingDays: ['MON'] },
    day: null, punches: [{ id: 'punch-1', type: 'IN', occurredAt: '2026-12-14T09:05:00.000Z', status: 'ACCEPTED', flags: [] }],
  } }));
  await page.route('**/api/v1/leave/balances/mine', (route) => route.fulfill({ json: { items: [], nextCursor: null } }));
  await page.route('**/api/v1/sites?**', (route) => route.fulfill({ json: { items: [{ id: 'site-1', name: 'North site', timezone: 'UTC' }], nextCursor: null } }));
  await page.route('**/api/v1/sites/site-1/geofences**', (route) => route.fulfill({ json: { items: [{ id: 'fence-1', name: 'Main gate', active: true }], nextCursor: null } }));
  await page.route('**/api/v1/shifts?**', (route) => route.fulfill({ json: { items: [{ id: 'shift-1', name: 'Day shift' }], nextCursor: null } }));
  await page.route('**/api/v1/users?**', (route) => {
    const status = new URL(route.request().url()).searchParams.get('status');
    const items = status === 'ACTIVE' ? [{ id: 'user-1', name: 'Asha', employeeCode: null, status, site: null, team: null }]
      : completeSetup ? [] : [{ id: 'user-2', name: 'Ravi', employeeCode: null, status, site: null, team: null }];
    return route.fulfill({ json: { items, nextCursor: null } });
  });
  await page.route('**/api/v1/shift-assignments?**', (route) => route.fulfill({ json: {
    items: completeSetup ? [{ id: 'assignment-1', userId: identity.userId, shiftId: 'shift-1', effectiveFrom: '2026-12-01', effectiveTo: null }] : [], nextCursor: null,
  } }));
  await page.route('**/api/v1/users/me/context', (route) => route.fulfill({ json: {
    site: { id: 'site-1', name: 'North site', timezone: 'UTC' }, team: null, managerName: null, geofences: [],
  } }));
  await page.route('**/api/v1/reports/exports', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/v1/reports/schedules', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/v1/reports/types/**', (route) => route.fulfill({ json: {
    title: 'Attendance register', context: null,
    headers: ['Employee name', 'Site timezone', 'Scheduled shift', 'Check in', 'Check out', 'Total worked minutes'],
    rows: [['Asha Patel', 'Asia/Kolkata', 'Morning shift', '08:00', '17:00', 480]],
  } }));
}

test('the visible navigation follows routes and exposes only permitted admin links', async ({ page, baseURL, isMobile }) => {
  await mockWorkspace(page, baseURL!, ['audit:read']);
  await page.goto('/tasks/board');
  const nav = page.getByRole('navigation', { name: 'Primary navigation' });
  const brand = page.getByRole('link', { name: 'Northwind Works' });
  await expect(brand).toHaveCount(1);
  await expect(brand).toBeVisible();
  await expect(page.getByRole('banner').getByText('Task Tracker')).toHaveCount(0);
  await expect(page.getByRole('main')).toHaveCount(1);
  const account = page.getByRole('banner').getByRole('button', { name: 'Asha' });
  await account.click();
  await expect(page.getByRole('banner').getByRole('button', { name: 'Sign out' })).toBeVisible();
  await account.click();
  await expect(page.getByRole('button', { name: 'Open navigation' })).toHaveCount(0);
  if (isMobile) {
    await expect(nav.getByRole('link', { name: 'More' })).toHaveCount(0);
    expect(await nav.evaluate((bar) => bar.scrollWidth > bar.clientWidth)).toBe(true);
    expect(await nav.evaluate((bar) => Math.abs(bar.getBoundingClientRect().bottom - innerHeight))).toBeLessThan(2);
    await expect(nav.getByRole('link', { name: 'Tasks' }).locator('svg')).toBeVisible();
  } else {
    await page.getByRole('button', { name: 'Collapse navigation' }).click();
    await expect(page.getByRole('banner').getByText('Northwind Works')).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Tasks' })).toBeVisible();
    await page.getByRole('button', { name: 'Expand navigation' }).click();
  }
  await expect(page.getByRole(isMobile ? 'banner' : 'complementary').getByRole('link', { name: 'Northwind Works' })).toBeVisible();
  await expect(nav).toHaveCount(1);
  await expect(nav.getByRole('link', { name: 'Tasks' })).toHaveAttribute('aria-current', 'page');
  const frame = () => page.getByRole('main').evaluate((main) => {
    const style = getComputedStyle(main);
    return [main.getBoundingClientRect().left, main.clientWidth, style.paddingInline];
  });
  const tasksFrame = await frame();
  const today = nav.getByRole('link', { name: 'Today' });
  await today.click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  await expect.poll(frame).toEqual(tasksFrame);
  await expect(today).toHaveAttribute('aria-current', 'page');
  await nav.getByRole('link', { name: 'Admin' }).click();
  const content = page.getByRole('main');
  await expect(content.getByRole('link', { name: 'Audit log' })).toBeVisible();
  await expect(content.getByRole('link', { name: 'Roles and permissions' })).toHaveCount(0);
});

test('mobile navigation stays in view while the install prompt is visible', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 760 });
  await mockWorkspace(page, baseURL!);
  await page.goto('/today');
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  await page.evaluate(() => {
    window.dispatchEvent(new Event('beforeinstallprompt'));
    window.dispatchEvent(new Event('pwa-action'));
  });
  const dismiss = page.getByRole('button', { name: 'Not now' });
  await expect(dismiss).toBeVisible();
  const tabs = page.getByRole('navigation', { name: 'Primary navigation' });
  const header = page.getByRole('banner');
  await expect(tabs).toHaveCSS('background-color', await header.evaluate((el) => getComputedStyle(el).backgroundColor));
  const selected = tabs.locator('a[aria-current="page"]');
  await expect(selected).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  const iconColor = await selected.locator('svg').evaluate((icon) => getComputedStyle(icon).color);
  const labelColor = await tabs.evaluate((el) => getComputedStyle(el).color);
  expect(iconColor).not.toBe(labelColor);
  await expect(selected).toHaveCSS('color', iconColor);
  await expect(selected).toHaveCSS('border-left-width', '0px');
  await expect(selected).toHaveCSS('border-right-width', '0px');
  await expect(selected).toHaveCSS('box-shadow', 'none');
  expect(await selected.evaluate((el) => {
    const line = getComputedStyle(el, '::before');
    return [line.backgroundColor, line.top, line.height];
  })).toEqual([iconColor, '0px', '3px']);
  await expect(tabs).toBeInViewport({ ratio: 1 });
  await expect(tabs).toHaveCSS('position', 'fixed');
  const content = page.getByRole('main');
  await content.evaluate((main) => {
    const spacer = document.createElement('div');
    spacer.style.height = '2400px';
    main.append(spacer);
  });
  for (const fraction of [0.5, 1, 0]) {
    const top = await content.evaluate((main, part) => {
      main.scrollTop = (main.scrollHeight - main.clientHeight) * part;
      return main.scrollTop;
    }, fraction);
    expect(top > 0).toBe(fraction > 0);
    expect(await tabs.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      return rect.bottom === innerHeight && el.contains(document.elementFromPoint(40, innerHeight - 25));
    })).toBe(true);
  }
  await page.evaluate(() => {
    Object.defineProperty(window.visualViewport, 'height', { configurable: true, value: 620 });
    window.visualViewport!.dispatchEvent(new Event('resize'));
  });
  await expect.poll(() => tabs.evaluate((el) => el.getBoundingClientRect().bottom)).toBe(620);
  await page.evaluate(() => {
    Reflect.deleteProperty(window.visualViewport!, 'height');
    window.visualViewport!.dispatchEvent(new Event('resize'));
  });
  await page.setViewportSize({ width: 360, height: 580 });
  await expect(tabs).toBeInViewport({ ratio: 1 });
  await dismiss.click();
  await expect(tabs).toBeInViewport({ ratio: 1 });
  await tabs.getByRole('link', { name: 'Tasks' }).click();
  await expect(page).toHaveURL(/\/tasks$/);
});

test('the app root opens the Today workspace instead of a placeholder', async ({ page, baseURL }) => {
  await mockWorkspace(page, baseURL!);
  await page.goto('/');
  await expect(page).toHaveURL(/\/today$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
});

test('Today displays the shift timeline without narrow viewport overflow', async ({ page, baseURL }) => {
  await mockWorkspace(page, baseURL!);
  await page.goto('/today');
  await page.getByRole('button', { name: 'Shift details' }).click();
  await expect(page.getByRole('heading', { name: 'Shift timeline' })).toBeVisible();
  await expect(page.getByRole('dialog').getByText('Day shift, 09:00–17:00')).toBeVisible();
  for (const width of [360, 390, 639, 640, 768, 1023, 1024, 1279, 1280, 1366, 1440, 1920, 2560]) {
    await page.setViewportSize({ width, height: 850 });
    expect(await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth))).toBe(width);
  }
});

test('keyboard users can skip the navigation and persist a theme across reloads', async ({ page, baseURL }) => {
  await mockWorkspace(page, baseURL!);
  await page.goto('/notifications');
  await expect(page.getByRole('button', { name: 'Asha' })).toBeVisible();
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await expect(skip).toBeFocused();
  await expect(skip).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  await page.getByRole('banner').getByRole('button', { name: 'Asha' }).click();
  const theme = page.getByRole('button', { name: 'Dark theme' });
  await expect(theme).toHaveAttribute('aria-pressed', 'false');
  await theme.focus();
  await page.keyboard.press('Space');
  await expect(theme).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
  await page.reload();
  await page.getByRole('banner').getByRole('button', { name: 'Asha' }).click();
  const themeAfterReload = page.getByRole('button', { name: 'Dark theme' });
  await expect(themeAfterReload).toHaveAttribute('aria-pressed', 'true');
  await themeAfterReload.click();
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
});

test('header language preference updates rendered pages and persists across navigation', async ({ page, baseURL }) => {
  await mockWorkspace(page, baseURL!);
  await page.goto('/notifications');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.getByRole('banner').getByRole('button', { name: 'Language' }).click();
  await page.getByRole('group', { name: 'Language' }).getByRole('button', { name: 'Hindi' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Notifications');
  await page.goto('/today');
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
});

test('an invalid language cookie falls back to English instead of an unsupported locale', async ({ page, baseURL }) => {
  await page.context().setExtraHTTPHeaders({ 'Accept-Language': 'fr-FR,fr;q=0.9' });
  await page.context().addCookies([{ name: 'task-tracker-locale', value: 'fr', url: baseURL! }]);
  await page.goto('/t/acme/login');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('group', { name: 'Language' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
});

test('Team requires explicit requests for sensitive attendance details and review notes for flagged punches', async ({ page, baseURL }) => {
  let correctionPending = true;
  await mockWorkspace(page, baseURL!, ['attendance:read', 'attendance:approve'], [{
    scope: 'TENANT', permissions: ['attendance:read', 'attendance:approve'],
  }]);
  await page.route('**/api/v1/attendance/live-board**', (route) => route.fulfill({ json: {
    items: [{ userId: 'user-2', name: 'Ravi Kumar', employeeCode: 'E-2', siteId: 'site-1', siteName: 'North site', lastPunchAt: '2026-12-14T08:00:00.000Z', flagged: true }],
    nextCursor: null, asOf: '2026-12-14T08:05:00.000Z',
  } }));
  await page.route('**/api/v1/attendance/register**', (route) => route.fulfill({ json: { items: [], nextCursor: null } }));
  await page.route('**/api/v1/attendance/flagged-punches**', (route) => route.fulfill({ json: {
    items: [{ id: 'punch-1', user: { id: 'user-2', name: 'Ravi Kumar', employeeCode: 'E-2' }, type: 'IN', serverTime: '2026-12-14T08:00:00.000Z', workDate: '2026-12-14', flags: ['OUTSIDE_GEOFENCE'], accuracyM: null, distanceM: null, withinGeofence: false, hasSelfie: true, site: { id: 'site-1', name: 'North site' } }],
    nextCursor: null,
  } }));
  let dayMapRequests = 0;
  let selfieRequests = 0;
  await page.route('**/api/v1/attendance/day-map**', async (route) => {
    dayMapRequests += 1;
    await route.fulfill({ json: {
      userId: 'user-2', workDate: '2026-12-14', siteId: 'site-1', timezone: 'UTC',
      punches: [{ id: 'punch-1', type: 'IN', occurredAt: '2026-12-14T08:00:00.000Z', serverTime: '2026-12-14T08:00:00.000Z', status: 'FLAGGED', flags: ['OUTSIDE_GEOFENCE'], rejectionReason: null, source: 'WEB', position: { lat: 12.9716, lng: 77.5946 }, accuracyM: 12, distanceM: 50, withinGeofence: false, geofenceId: null, hasSelfie: true, review: null }],
      geofences: [{ id: 'fence-1', name: 'Main gate', center: { lat: 12.972, lng: 77.595 }, radiusM: 100, active: true }],
    } });
  });
  await page.route('**/api/v1/attendance/punches/punch-1/selfie', async (route) => {
    selfieRequests += 1;
    await route.fulfill({ json: { url: 'https://files.example.test/signed-selfie', expiresAt: '2030-12-16T09:01:00.000Z' } });
  });
  await page.route('**/api/v1/attendance/punches/punch-1/review', async (route) => {
    expect(route.request().postDataJSON()).toEqual({ decision: 'ACKNOWLEDGED', comment: 'Reviewed on site' });
    await route.fulfill({ json: { review: { id: 'review-1', punchId: 'punch-1', userId: 'user-2', reviewerId: 'user-1', decision: 'ACKNOWLEDGED', comment: 'Reviewed on site', createdAt: '2026-12-14T09:00:00.000Z' }, day: null } });
  });
  await page.route('**/api/v1/attendance/regularization-requests/pending**', (route) => route.fulfill({ json: {
    items: correctionPending ? [{
      id: 'correction-1', userId: 'user-2', workDate: '2026-12-14', correctionType: 'WRONG_TIMES',
      proposedIn: '2026-12-14T08:00:00.000Z', proposedOut: '2026-12-14T17:00:00.000Z', reason: 'Corrected after supervisor review',
      status: 'PENDING', reviewerId: null, reviewedAt: null, reviewComment: null, supersededByRequestId: null,
      createdAt: '2026-12-14T09:00:00.000Z', updatedAt: '2026-12-14T09:00:00.000Z',
      requester: { id: 'user-2', name: 'Ravi Kumar', employeeCode: 'E-2' }, supersedesRequestId: 'earlier-correction',
      punches: [], day: null,
    }] : [], nextCursor: null,
  } }));
  await page.route('**/api/v1/attendance/regularization-requests/correction-1/approve', async (route) => {
    expect(route.request().postDataJSON()).toEqual({ comment: 'Verified against roster' });
    correctionPending = false;
    await route.fulfill({ json: { request: { id: 'correction-1', userId: 'user-2', workDate: '2026-12-14', correctionType: 'WRONG_TIMES', proposedIn: '2026-12-14T08:00:00.000Z', proposedOut: '2026-12-14T17:00:00.000Z', reason: 'Corrected after supervisor review', status: 'APPROVED', reviewerId: 'user-1', reviewedAt: '2026-12-16T09:00:00.000Z', reviewComment: 'Verified against roster', supersededByRequestId: null, createdAt: '2026-12-14T09:00:00.000Z', updatedAt: '2026-12-16T09:00:00.000Z' }, day: null } });
  });
  await page.goto('/team');
  await expect(page.getByRole('heading', { level: 1, name: 'Team attendance' })).toBeVisible();
  const navigation = page.getByRole('navigation', { name: 'Primary navigation' });
  await expect(navigation.getByRole('link', { name: 'Team' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('listitem').filter({ hasText: 'Ravi Kumar' })).toBeVisible();
  await expect(page.getByLabel('From')).toHaveCount(0);
  await page.getByRole('button', { name: 'Attendance register' }).click();
  const from = page.getByLabel('From');
  await expect(from).toBeVisible();
  const fromValue = await from.inputValue();
  await page.getByRole('button', { name: 'Checked in now' }).click();
  await expect(page.getByLabel('From')).toHaveCount(0);
  await page.getByRole('button', { name: 'Attendance register' }).click();
  await expect(page.getByLabel('From')).toHaveValue(fromValue);
  expect(dayMapRequests).toBe(0);
  expect(selfieRequests).toBe(0);
  await page.getByRole('button', { name: 'Flagged punches to review' }).click();
  await expect(page.getByText('Outside the geofence')).toBeVisible();
  await page.getByRole('button', { name: 'Review this punch' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(dayMapRequests).toBe(0);
  expect(selfieRequests).toBe(0);
  await page.getByRole('button', { name: 'View day location details' }).click();
  await expect(page.getByRole('heading', { name: 'Punch location details' })).toBeVisible();
  await expect(page.getByText(/Coordinates 12\.9716, 77\.5946/)).toBeVisible();
  expect(dayMapRequests).toBe(1);
  await page.getByRole('button', { name: 'Close location details' }).click();
  await page.getByRole('button', { name: 'Request secure selfie link' }).click();
  await expect(page.getByRole('link', { name: 'Open punch selfie' })).toHaveAttribute('href', 'https://files.example.test/signed-selfie');
  expect(selfieRequests).toBe(1);
  const comment = page.getByLabel('Review note');
  const acknowledge = page.getByRole('button', { name: 'Acknowledge punch' });
  await expect(acknowledge).toBeDisabled();
  await comment.fill('Reviewed on site');
  await acknowledge.click();
  await expect(page.getByRole('status').filter({ hasText: 'Punch acknowledged.' })).toBeVisible();
  await page.getByRole('button', { name: 'Attendance corrections to review' }).click();
  await page.getByRole('button', { name: 'Review correction' }).click();
  const approveCorrection = page.getByRole('button', { name: 'Approve correction' });
  await expect(approveCorrection).toBeDisabled();
  await page.getByLabel('I confirm replacing the existing correction').check();
  await page.getByLabel('Decision note (optional for approval)').fill('Verified against roster');
  await approveCorrection.click();
  await expect(page.getByRole('status').filter({ hasText: 'Attendance correction approved.' })).toBeVisible();
  await expect(page.getByText('No attendance corrections are waiting for review.')).toBeVisible();
  for (const width of [360, 390, 639, 640, 768, 1023, 1024, 1279, 1280, 1366, 1440, 1920, 2560]) {
    await page.setViewportSize({ width, height: 850 });
    expect(await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth))).toBe(width);
  }
});

test('Team shows a restricted review view without requesting the review queues', async ({ page, baseURL }) => {
  let reviewRequests = 0;
  await mockWorkspace(page, baseURL!, ['attendance:read']);
  await page.route('**/api/v1/attendance/live-board**', (route) => route.fulfill({ status: 403, contentType: 'application/problem+json', body: JSON.stringify({ title: 'Forbidden', status: 403 }) }));
  await page.route('**/api/v1/attendance/register**', (route) => route.fulfill({ json: { items: [], nextCursor: null } }));
  await page.route('**/api/v1/attendance/flagged-punches**', async (route) => {
    reviewRequests += 1;
    await route.fulfill({ json: { items: [], nextCursor: null } });
  });
  await page.route('**/api/v1/attendance/regularization-requests/pending**', async (route) => {
    reviewRequests += 1;
    await route.fulfill({ json: { items: [], nextCursor: null } });
  });
  await page.goto('/team');
  await expect(page.getByText('Your access does not include team attendance.')).toBeVisible();
  await page.getByRole('button', { name: 'Attendance register' }).click();
  await expect(page.getByText('No attendance records match these dates.')).toBeVisible();
  await page.getByRole('button', { name: 'Flagged punches to review' }).click();
  await expect(page.getByText('Your access does not include flagged-punch review.')).toBeVisible();
  await page.getByRole('button', { name: 'Attendance corrections to review' }).click();
  await expect(page.getByText('Your access does not include flagged-punch review.')).toBeVisible();
  expect(reviewRequests).toBe(0);
});

test('Tenant Admin sees the next unfinished setup step from Today', async ({ page, baseURL }) => {
  await mockWorkspace(page, baseURL!, ['org:read', 'org:write', 'attendance:read', 'attendance:configure', 'geofences:write', 'users:read', 'users:write'], [{
    scope: 'TENANT', systemKey: 'TENANT_ADMIN', permissions: ['org:read', 'org:write', 'attendance:read', 'attendance:configure', 'geofences:write', 'users:read', 'users:write'],
  }]);
  await page.goto('/today');
  const continueSetup = page.getByRole('link', { name: 'Continue setup' });
  await expect(continueSetup).toHaveAttribute('href', '/admin/shifts');
});

test('Tenant Admin completes setup alone with their own shift', async ({ page, baseURL }) => {
  await mockWorkspace(page, baseURL!, ['org:read', 'org:write', 'attendance:read', 'attendance:configure', 'geofences:write', 'users:read', 'users:write'], [{
    scope: 'TENANT', systemKey: 'TENANT_ADMIN', permissions: ['org:read', 'org:write', 'attendance:read', 'attendance:configure', 'geofences:write', 'users:read', 'users:write'],
  }], true);
  await page.goto('/admin');
  await expect(page.getByRole('heading', { level: 2, name: 'Your workspace is ready' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open Today to record a check-in' })).toHaveAttribute('href', '/today');
});

test('wide tables scroll locally without overflowing the shell at supported widths', async ({ page, baseURL, isMobile }) => {
  test.setTimeout(60_000);
  await mockWorkspace(page, baseURL!);
  await page.goto('/reports');
  await expect(page.getByText('Choose a valid date range or year.')).toBeVisible();
  if (isMobile) await page.getByRole('button', { name: 'Filters' }).click();
  await page.getByLabel('From').fill('2026-12-01');
  await page.getByLabel('To').fill('2026-12-14');
  if (isMobile) await page.getByRole('button', { name: 'Show report' }).click();
  const tableFrame = page.getByRole('region', { name: 'Attendance register' });
  await expect(tableFrame.getByRole('table')).toBeVisible();
  for (const width of [360, 390, 639, 640, 768, 1023, 1024, 1279, 1280, 1366, 1440, 1920, 2560]) {
    await page.setViewportSize({ width, height: 850 });
    const nav = page.getByRole('navigation', { name: 'Primary navigation' });
    await expect(nav).toHaveCount(1);
    await expect(nav.getByRole('link', { name: 'Reports' })).toHaveAttribute('aria-current', 'page');
    for (const link of await nav.getByRole('link').all()) {
      const bounds = await link.boundingBox();
      expect(bounds?.height).toBeGreaterThanOrEqual(44);
      expect(bounds?.width).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth))).toBe(width);
    if (width < 1024) await expect(nav.getByRole('link', { name: 'Reports' })).toBeInViewport({ ratio: 0.95 });
    if (width === 360) {
      expect(await tableFrame.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
      await tableFrame.focus();
      await expect(tableFrame).toBeFocused();
    }
  }
});

test('Reports switch filters, export states, and schedules without leaving the page', async ({ page, baseURL }) => {
  await mockWorkspace(page, baseURL!, ['reports:read']);
  let exportPolls = 0;
  let schedules: Array<{ id: string; type: string; format: string; intervalDays: number; nextRunAt: string }> = [];
  await page.route('**/api/v1/reports/types/overdue-tasks**', (route) => route.fulfill({ json: {
    title: 'Overdue tasks', context: null, headers: ['Task', 'Days late'], rows: [['Inspect the packing line', 3]],
  } }));
  await page.route('**/api/v1/reports/types/leave-balances**', (route) => route.fulfill({ json: {
    title: 'Leave balances', context: '2026', headers: ['Person', 'Available'], rows: [['Asha', 10]],
  } }));
  await page.route('**/api/v1/reports/exports', async (route) => {
    if (route.request().method() === 'POST') {
      expect(route.request().postDataJSON()).toMatchObject({ type: 'overdue-tasks', format: 'CSV' });
      await route.fulfill({ json: { id: 'export-1', status: 'QUEUED' } });
      return;
    }
    await route.fulfill({ json: [
      { id: 'export-1', reportType: 'overdue-tasks', format: 'CSV', status: 'QUEUED', createdAt: '2026-12-14T00:00:00.000Z' },
      { id: 'export-2', reportType: 'overdue-tasks', format: 'PDF', status: 'FAILED', createdAt: '2026-12-14T00:00:00.000Z' },
      { id: 'export-3', reportType: 'overdue-tasks', format: 'XLSX', status: 'READY', createdAt: '2026-12-14T00:00:00.000Z' },
    ] });
  });
  await page.route('**/api/v1/reports/exports/export-1', async (route) => {
    exportPolls += 1;
    await route.fulfill({ json: { id: 'export-1', status: 'READY', url: 'https://files.example.test/report.csv', error: null } });
  });
  await page.route('**/api/v1/reports/exports/export-3', async (route) => {
    await route.fulfill({ json: { id: 'export-3', status: 'READY', url: null, error: null } });
  });
  await page.route('**/api/v1/reports/schedules', async (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON();
      expect(body).toMatchObject({ type: 'leave-balances', format: 'CSV', intervalDays: 7 });
      schedules = [{ id: 'schedule-1', type: 'leave-balances', format: 'CSV', intervalDays: body.intervalDays, nextRunAt: '2026-12-21T00:00:00.000Z' }];
      await route.fulfill({ json: { id: 'schedule-1', nextRunAt: '2026-12-21T00:00:00.000Z' } });
      return;
    }
    await route.fulfill({ json: schedules });
  });
  await page.route('**/api/v1/reports/schedules/schedule-1', async (route) => {
    schedules = [];
    await route.fulfill({ status: 204, body: '' });
  });
  await page.goto('/reports');
  await page.getByLabel('Report', { exact: true }).selectOption('overdue-tasks');
  await expect(page.getByRole('region', { name: 'Overdue tasks' }).getByRole('cell', { name: '3' })).toBeVisible();
  await page.getByRole('button', { name: 'Export report', exact: true }).click();
  await page.getByRole('button', { name: 'Export CSV' }).click();
  await expect(page.getByRole('link', { name: 'Download' })).toHaveAttribute('href', 'https://files.example.test/report.csv');
  await expect(page.getByText('Export failed')).toBeVisible();
  await expect(page.getByText('Download expired')).toBeVisible();
  expect(exportPolls).toBeGreaterThan(0);
  await page.getByLabel('Report', { exact: true }).selectOption('leave-balances');
  await expect(page.getByRole('region', { name: 'Leave balances' }).getByRole('cell', { name: '10' })).toBeVisible();
  await page.getByRole('button', { name: 'Schedule report email', exact: true }).click();
  await page.getByLabel('Every few days').fill('7');
  await page.getByRole('button', { name: 'Schedule report', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Report schedule created.' })).toBeVisible();
  await expect(page.getByText('Every 7 days')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByText('No scheduled reports.')).toBeVisible();
});

test('admin navigation follows permissions, direct sections, and keyboard back', async ({ page, baseURL, isMobile }) => {
  await mockWorkspace(page, baseURL!, [], [], false, false);
  await page.goto('/admin');
  const main = page.getByRole('main');
  await expect(main.getByRole('status').filter({ hasText: 'Your account has no administration sections' })).toBeVisible();
  await page.getByRole('banner').getByRole('button', { name: 'Asha' }).click();
  const security = page.getByRole('link', { name: 'Set up multi-factor authentication' });
  await expect(security).toHaveAttribute('href', '/security/mfa');
  await expect(main.getByRole('link', { name: 'Set up multi-factor authentication' })).toHaveCount(0);

  async function asUser(permissions: string[], grants: unknown[]) {
    await page.unroute('**/api/v1/auth/me');
    await page.route('**/api/v1/auth/me', (route) => route.fulfill({ json: {
      userId: 'user-1', tenantId: 'tenant-1', name: 'Asha', mfaEnabled: true, permissions, grants,
    } }));
  }

  await asUser(['geofences:write', 'org:read'], [{ scope: 'SITE', permissions: ['geofences:write', 'org:read'] }]);
  await page.goto('/admin');
  await expect(main.getByRole('heading', { name: 'Workspace' })).toBeVisible();
  await expect(main.getByRole('link', { name: 'Sites and geofences' })).toBeVisible();
  await expect(main.getByRole('heading', { name: 'Organization' })).toBeVisible();
  await expect(main.getByRole('heading', { name: 'Security' })).toHaveCount(0);
  await expect(main.getByRole('link', { name: 'Roles and permissions' })).toHaveCount(0);
  await expect(main.getByRole('link', { name: 'Leave administration' })).toHaveCount(0);

  await asUser(['org:read', 'leave:approve'], [{ scope: 'TEAM', permissions: ['org:read', 'leave:approve'] }]);
  await page.goto('/admin');
  await expect(main.getByRole('link', { name: 'Organization' })).toBeVisible();
  await expect(main.getByRole('heading', { name: 'People' })).toHaveCount(0);
  await expect(main.getByRole('link', { name: 'Leave administration' })).toHaveCount(0);

  await asUser(
    ['settings:write', 'geofences:write', 'attendance:configure', 'users:read', 'org:read', 'roles:manage', 'audit:read'],
    [{ scope: 'TENANT', permissions: ['settings:write', 'leave:approve'] }],
  );
  await page.goto('/admin');
  for (const name of ['Workspace', 'Organization', 'People', 'Attendance', 'Task configuration', 'Security']) {
    await expect(main.getByRole('heading', { name })).toBeVisible();
  }
  await expect(main.getByRole('link', { name: 'Leave administration' })).toHaveAttribute('href', '/leave?view=administration');
  const nav = page.getByRole('navigation', { name: 'Primary navigation' });
  if (isMobile) {
    await page.goto('/today');
    await nav.evaluate((bar) => { bar.scrollLeft = bar.scrollWidth; });
    await nav.getByRole('link', { name: 'Admin' }).click();
    await expect(nav.getByRole('link', { name: 'Admin' })).toHaveAttribute('aria-current', 'page');
  } else {
    await expect(nav.getByRole('link', { name: 'Admin', exact: true })).toHaveAttribute('aria-current', 'page');
  }

  await page.goto('/admin/settings?section=sites');
  await expect(page.getByRole('button', { name: 'Sites and geofences' })).toHaveAttribute('aria-current', 'page');
  await page.getByRole('link', { name: 'Back to Admin' }).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Admin' })).toBeVisible();

  await page.goto('/admin/audit');
  await expect(nav.getByRole('link', { name: 'Admin', exact: true })).toHaveAttribute('aria-current', 'page');

  await page.route('**/api/v1/leave/**', (route) => route.fulfill({ json: { items: [], users: [], nextCursor: null } }));
  await page.route('**/api/v1/leave/types**', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/v1/users/directory**', (route) => route.fulfill({ json: { items: [], nextCursor: null } }));
  await page.goto('/leave?view=administration');
  await expect(page.getByRole('button', { name: 'Administration', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('report histories distinguish pending, failed and empty responses', async ({ page, baseURL }) => {
  await mockWorkspace(page, baseURL!, ['reports:read']);
  let release!: () => void;
  const waiting = new Promise<void>((resolve) => { release = resolve; });
  for (const path of ['exports', 'schedules']) {
    let failed = false;
    await page.route('**/api/v1/reports/' + path, async (route) => {
      await waiting;
      if (failed) return route.fulfill({ json: [] });
      failed = true;
      return route.fulfill({ status: 408, json: {} });
    });
  }
  await page.goto('/reports');
  const histories = page.locator('.export-history, .schedule-history');
  await expect(histories.getByText('Loading report\u2026')).toHaveCount(2);
  await expect(histories.getByText(/No exports yet|No scheduled reports/)).toHaveCount(0);
  release();
  await expect(histories.getByRole('alert')).toHaveCount(2);
  await expect(histories.getByText(/No exports yet|No scheduled reports/)).toHaveCount(0);
  await page.locator('.export-history').getByRole('button', { name: 'Retry' }).click();
  await expect(histories.getByText('No exports yet.')).toBeVisible();
  await expect(histories.getByRole('alert')).toHaveCount(1);
  await page.locator('.schedule-history').getByRole('button', { name: 'Retry' }).click();
  await expect(histories.getByText('No scheduled reports.')).toBeVisible();
  await expect(histories.getByRole('alert')).toHaveCount(0);
});
