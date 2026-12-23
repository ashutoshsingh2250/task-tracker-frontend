import { expect, test } from '@playwright/test';

test('standalone manifest has usable icons and launches Today', async ({ page, request }) => {
  await page.goto('/t/default/login');
  const response = await request.get('/manifest.webmanifest');
  const manifest = await response.json();
  expect(manifest).toMatchObject({ start_url: '/today', display: 'standalone', scope: '/' });
  expect(manifest.icons).toHaveLength(3);
  for (const icon of manifest.icons) {
    const dimensions = await page.evaluate(async src => {
      const image = new Image();
      image.src = src;
      await image.decode();
      return [image.naturalWidth, image.naturalHeight].join('x');
    }, String(icon.src));
    expect(dimensions).toBe(icon.sizes);
  }
  if (process.env.PWA_PRODUCTION) {
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, undefined, { timeout: 15000 });
    const client = await page.context().newCDPSession(page);
    expect((await client.send('Page.getInstallabilityErrors')).installabilityErrors).toEqual([]);
    await page.context().setOffline(true);
    await page.goto('/today');
    await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
  }
});
