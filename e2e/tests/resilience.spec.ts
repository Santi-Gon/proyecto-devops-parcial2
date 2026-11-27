import { test, expect } from '../fixtures/test';
import { unique, openCreateModal, fillUserForm, rowFor } from '../fixtures/helpers';

test.describe('error and loading resilience', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible();
  });

  test('API failure on list displays a recoverable error', async ({ page }) => {
    await page.route('/api/users**', async (route) => {
      await route.fulfill({
        status: 500,
        body: JSON.stringify({ statusCode: 500, error: 'Server error' }),
      });
    });
    await page.reload();
    await expect(page.getByText('Server error')).toBeVisible();
  });

  test('delayed list request shows loading state', async ({ page }) => {
    await page.route('/api/users**', async (route) => {
      const response = await route.fetch();
      await new Promise((r) => setTimeout(r, 500));
      await route.fulfill({ response });
    });
    await page.reload();
    await expect(page.locator('.animate-spin').first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible();
  });

  test('duplicate submit is prevented while creating a user', async ({ page }) => {
    const token = unique();
    const email = `${token}@test.local`;
    await page.route('/api/users', async (route) => {
      const response = await route.fetch();
      await new Promise((r) => setTimeout(r, 500));
      await route.fulfill({ response });
    });
    const dialog = await openCreateModal(page);
    await fillUserForm(dialog, { name: `Created ${token}`, email });
    const button = dialog.getByRole('button', { name: 'Create user' });
    await button.click();
    await expect(button).toBeDisabled();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
    await expect(rowFor(page, email)).toBeVisible();
  });

  test('modal remains open after a validation failure', async ({ page }) => {
    const dialog = await openCreateModal(page);
    await fillUserForm(dialog, { name: 'Bad', email: `${unique()}@test.local`, password: 'short' });
    await dialog.getByRole('button', { name: 'Create user' }).click();
    await expect(dialog).toBeVisible();
    await expect(page.getByText(/Password must be at least 8 characters/)).toBeVisible();
  });

  test('create user error clears after a successful retry', async ({ page }) => {
    const dialog = await openCreateModal(page);
    const token = unique();
    await fillUserForm(dialog, { name: 'Retry', email: `${token}@test.local`, password: 'short' });
    await dialog.getByRole('button', { name: 'Create user' }).click();
    await expect(page.getByText(/Password must be at least 8 characters/)).toBeVisible();

    await dialog.locator('input[name="password"]').fill('Passw0rd1');
    await dialog.getByRole('button', { name: 'Create user' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText(/Password must be at least 8 characters/)).toBeHidden();
  });

  test('logout API failure still clears local session', async ({ page }) => {
    await page.route('/api/auth/logout', async (route) => {
      await route.fulfill({
        status: 500,
        body: JSON.stringify({ statusCode: 500, error: 'Logout failed' }),
      });
    });
    await page.getByRole('button', { name: 'Logout' }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('form submit button stays disabled while submitting', async ({ page }) => {
    const token = unique();
    const email = `${token}@test.local`;
    await page.route('/api/users', async (route) => {
      const response = await route.fetch();
      await new Promise((r) => setTimeout(r, 500));
      await route.fulfill({ response });
    });
    const dialog = await openCreateModal(page);
    await fillUserForm(dialog, { name: `Submitting ${token}`, email });
    const button = dialog.getByRole('button', { name: 'Create user' });
    const responsePromise = page.waitForResponse('/api/users');
    await button.click();
    await expect(button).toBeDisabled();
    await responsePromise;
  });
});
