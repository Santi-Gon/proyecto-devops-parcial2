import { test, expect } from '../fixtures/test';
import { loginAs } from '../fixtures/helpers';

test.use({ storageState: { cookies: [], origins: [] } });

test.describe('session lifecycle', () => {
  test('logout returns to the login page', async ({ page, workerEnv }) => {
    await loginAs(page, workerEnv.adminEmail, workerEnv.adminPassword);
    await page.getByRole('button', { name: 'Logout' }).click();
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('logout clears session so protected routes redirect', async ({ page, workerEnv }) => {
    await loginAs(page, workerEnv.adminEmail, workerEnv.adminPassword);
    await page.getByRole('button', { name: 'Logout' }).click();
    await page.goto('/');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('page reload preserves an active session', async ({ page, workerEnv }) => {
    await loginAs(page, workerEnv.adminEmail, workerEnv.adminPassword);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible();
    await expect(page.getByText('Signed in as Administrator')).toBeVisible();
  });

  test('direct access to root redirects to login when unauthenticated', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('direct access to login redirects to root when already authenticated', async ({ page, workerEnv }) => {
    await loginAs(page, workerEnv.adminEmail, workerEnv.adminPassword);
    await page.goto('/login');
    await expect(page).toHaveURL(/\/$/);
  });
});
