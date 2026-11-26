import { test, expect } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

test('logout returns to the login page and clears the session', async ({ page }) => {
  await page.goto('/login');
  await page.getByPlaceholder('admin@uteq.edu.mx').fill('admin@uteq.edu.mx');
  await page.locator('input[type="password"]').fill('Admin1234');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible();

  await page.getByRole('button', { name: 'Logout' }).click();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);

  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);
});