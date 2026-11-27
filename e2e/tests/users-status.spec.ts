import { test, expect } from '../fixtures/test';
import { apiCreateUser, apiDeactivateUser, rowFor } from '../fixtures/helpers';

test.describe('user status and soft delete', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible();
  });

  test('status toggle deactivates an active user', async ({ page }) => {
    const user = await apiCreateUser(page);
    await page.reload();
    const row = rowFor(page, user.email);
    await expect(row.locator('.badge-active')).toBeVisible();
    await row.getByRole('button', { name: 'Deactivate user' }).click();
    await expect(row.locator('.badge-inactive')).toBeVisible();
  });

  test('status toggle reactivates an inactive user', async ({ page }) => {
    const user = await apiCreateUser(page);
    await apiDeactivateUser(page, user.id);
    await page.reload();
    const row = rowFor(page, user.email);
    await expect(row.locator('.badge-inactive')).toBeVisible();
    await row.getByRole('button', { name: 'Activate user' }).click();
    await expect(row.locator('.badge-active')).toBeVisible();
  });

  test('soft delete sets INACTIVE and keeps the row visible', async ({ page }) => {
    const user = await apiCreateUser(page);
    await page.reload();
    const row = rowFor(page, user.email);
    await expect(row.locator('.badge-active')).toBeVisible();
    page.once('dialog', (dialog) => dialog.accept());
    await row.getByRole('button', { name: 'Soft delete user' }).click();
    await expect(row.locator('.badge-inactive')).toBeVisible();
  });

  test('soft delete persists across reload', async ({ page }) => {
    const user = await apiCreateUser(page);
    await page.reload();
    const row = rowFor(page, user.email);
    page.once('dialog', (dialog) => dialog.accept());
    await row.getByRole('button', { name: 'Soft delete user' }).click();
    await expect(row.locator('.badge-inactive')).toBeVisible();

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible();
    const reloadedRow = rowFor(page, user.email);
    await expect(reloadedRow).toBeVisible();
    await expect(reloadedRow.locator('.badge-inactive')).toBeVisible();
  });

  test('canceling soft delete leaves the user active', async ({ page }) => {
    const user = await apiCreateUser(page);
    await page.reload();
    const row = rowFor(page, user.email);
    page.once('dialog', (dialog) => dialog.dismiss());
    await row.getByRole('button', { name: 'Soft delete user' }).click();
    await expect(row.locator('.badge-active')).toBeVisible();
  });

  test('deactivated user appears in INACTIVE status filter', async ({ page }) => {
    const user = await apiCreateUser(page);
    await apiDeactivateUser(page, user.id);
    await page.reload();
    const statusSelect = page.locator('select').filter({ hasText: 'All statuses' });
    await statusSelect.selectOption('INACTIVE');
    await expect(rowFor(page, user.email)).toBeVisible();
    await statusSelect.selectOption('ACTIVE');
    await expect(rowFor(page, user.email)).toBeHidden();
  });

  test('reactivated user appears in ACTIVE status filter', async ({ page }) => {
    const user = await apiCreateUser(page);
    await apiDeactivateUser(page, user.id);
    await page.request.patch(`/api/users/${user.id}/status`, { data: { status: 'ACTIVE' } });
    await page.reload();
    const statusSelect = page.locator('select').filter({ hasText: 'All statuses' });
    await statusSelect.selectOption('ACTIVE');
    await expect(rowFor(page, user.email)).toBeVisible();
    await statusSelect.selectOption('INACTIVE');
    await expect(rowFor(page, user.email)).toBeHidden();
  });

  test('soft deleted user can be reactivated via status toggle', async ({ page }) => {
    const user = await apiCreateUser(page);
    await page.reload();
    const row = rowFor(page, user.email);
    page.once('dialog', (dialog) => dialog.accept());
    await row.getByRole('button', { name: 'Soft delete user' }).click();
    await expect(row.locator('.badge-inactive')).toBeVisible();
    await row.getByRole('button', { name: 'Activate user' }).click();
    await expect(row.locator('.badge-active')).toBeVisible();
  });
});
