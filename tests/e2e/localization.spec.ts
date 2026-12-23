import { expect, test } from '@playwright/test';
import hi from '../../messages/hi.json';

test('login language preference survives reload and overrides the browser', async ({ page }) => {
  await page.goto('/t/default/login');
  const html = page.locator('html');
  await page.getByRole('button', { name: 'Hindi', exact: true }).click();
  await expect(html).toHaveAttribute('lang', 'hi');
  await page.reload();
  await expect(page.getByRole('group', { name: hi.Navigation.language })).toBeVisible();
  await expect(page).toHaveTitle(hi.App.name);
  await page.getByRole('button', { name: 'English', exact: true }).click();
  await expect(html).toHaveAttribute('lang', 'en');
});
