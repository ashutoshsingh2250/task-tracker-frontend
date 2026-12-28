import { expect, test } from '@playwright/test';

for (const route of ['settings', 'users', 'org', 'roles', 'shifts', 'holidays', 'task-statuses', 'audit']) {
  test('one local Admin return link on direct load of ' + route, async ({ page, baseURL }) => {
    const permissions = ['settings:write', 'users:read', 'org:read', 'roles:manage', 'attendance:configure', 'audit:read'];
    const identity = { tenantId: 'tenant', userId: 'admin' };
    await page.context().addCookies([{ name: 'tt_session', value: 'session', url: baseURL! }]);
    await page.route('**/api/v1/**', async request => {
      const path = new URL(request.request().url()).pathname;
      if (path.endsWith('/auth/session')) return request.fulfill({ json: { ...identity, sessionId: 'session' } });
      if (path.endsWith('/auth/me')) return request.fulfill({ json: {
        ...identity, name: 'Admin', permissions, grants: [{ scope: 'TENANT', permissions }], mfaEnabled: true,
      } });
      // A denied resource must leave both navigation paths usable.
      return request.fulfill({ status: 403, json: { status: 403 } });
    });
    await page.goto('/admin/' + route);
    const main = page.getByRole('main');
    const back = main.getByRole('link', { name: 'Back to Admin', exact: true });
    await expect(back).toHaveCount(1);
    await expect(back).toHaveAttribute('href', '/admin');
    await expect(page.locator('nav a[href="/admin"][aria-current="page"]:visible')).toHaveCount(1);
    await page.evaluate(() => document.fonts.ready);
    if (route === 'settings') {
      const original = page.viewportSize()!;
      for (const width of [360, 390, 639, 640, 767, 768, 820, 1023, 1024, 1279, 1280, 1440, 1920, 2560]) {
        await page.setViewportSize({ width, height: width === 820 ? 390 : 800 });
        await expect(back).toBeVisible();
        const geometry = await main.evaluate(element => {
          const title = element.querySelector('h1')!.getBoundingClientRect();
          const link = element.querySelector('.back-link')!.getBoundingClientRect();
          return {
            overflow: document.documentElement.scrollWidth - innerWidth,
            overlap: title.right > link.left && link.right > title.left && title.bottom > link.top && link.bottom > title.top,
          };
        });
        expect(geometry, 'Settings at ' + width).toEqual({ overflow: 0, overlap: false });
      }
      await page.setViewportSize(original);
    }
    await back.focus();
    await expect(back).toBeFocused();
    // WebKit rounds intersection rectangles for fractional text widths. Check the four edges directly.
    const bounds = await back.evaluate(link => {
      const rect = link.getBoundingClientRect();
      return { height: rect.height, clearance: Math.min(rect.left, rect.top, innerWidth - rect.right, innerHeight - rect.bottom) };
    });
    expect(bounds.height).toBeGreaterThanOrEqual(44);
    expect(bounds.clearance).toBeGreaterThanOrEqual(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: test.info().outputPath(route + '.png'), scale: 'css' });
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/admin$/);
    await expect(main.getByRole('heading', { level: 1, name: 'Admin' })).toBeVisible();
  });
}
