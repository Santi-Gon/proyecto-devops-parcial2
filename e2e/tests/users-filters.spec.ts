import { test, expect } from '../fixtures/test';
import { unique, apiCreateUser, rowFor } from '../fixtures/helpers';

test.describe('search, filters, and pagination', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible();
  });

  test('search filters the table by name', async ({ page }) => {
    const token = unique();
    const match = await apiCreateUser(page, { name: `Searchable ${token}` });
    const other = await apiCreateUser(page);
    await page.reload();
    const search = page.getByPlaceholder('Search by name or email...');
    await search.fill(token);
    await expect(rowFor(page, match.email)).toBeVisible();
    await expect(rowFor(page, other.email)).toBeHidden();
  });

  test('search filters the table by email', async ({ page }) => {
    const match = await apiCreateUser(page);
    const other = await apiCreateUser(page);
    await page.reload();
    const search = page.getByPlaceholder('Search by name or email...');
    await search.fill(match.email);
    await expect(rowFor(page, match.email)).toBeVisible();
    await expect(rowFor(page, other.email)).toBeHidden();
  });

  test('search with no matching results shows empty state', async ({ page }) => {
    await page.getByPlaceholder('Search by name or email...').fill('no-such-user-xyz123');
    await expect(page.getByText('No users found.')).toBeVisible();
  });

  test('status filter ACTIVE hides inactive users', async ({ page }) => {
    const user = await apiCreateUser(page);
    await page.request.patch(`/api/users/${user.id}/status`, { data: { status: 'INACTIVE' } });
    await page.reload();
    const statusSelect = page.locator('select').filter({ hasText: 'All statuses' });
    await statusSelect.selectOption('ACTIVE');
    await expect(rowFor(page, user.email)).toBeHidden();
  });

  test('status filter INACTIVE shows inactive users', async ({ page }) => {
    const user = await apiCreateUser(page);
    await page.request.patch(`/api/users/${user.id}/status`, { data: { status: 'INACTIVE' } });
    await page.reload();
    const statusSelect = page.locator('select').filter({ hasText: 'All statuses' });
    await statusSelect.selectOption('INACTIVE');
    await expect(rowFor(page, user.email)).toBeVisible();
  });

  test('role filter ADMIN shows only admins', async ({ page }) => {
    const adminUser = await apiCreateUser(page, { role: 'ADMIN' });
    const regularUser = await apiCreateUser(page, { role: 'USER' });
    await page.reload();
    const roleSelect = page.locator('select').filter({ hasText: 'All roles' });
    await roleSelect.selectOption('ADMIN');
    await expect(rowFor(page, adminUser.email)).toBeVisible();
    await expect(rowFor(page, regularUser.email)).toBeHidden();
  });

  test('role filter USER shows only regular users', async ({ page }) => {
    const adminUser = await apiCreateUser(page, { role: 'ADMIN' });
    const regularUser = await apiCreateUser(page, { role: 'USER' });
    await page.reload();
    const roleSelect = page.locator('select').filter({ hasText: 'All roles' });
    await roleSelect.selectOption('USER');
    await expect(rowFor(page, regularUser.email)).toBeVisible();
    await expect(rowFor(page, adminUser.email)).toBeHidden();
  });

  test('combined search, status, and role filters work together', async ({ page }) => {
    const token = unique();
    const target = await apiCreateUser(page, { name: `Combo ${token}`, role: 'ADMIN' });
    await page.request.patch(`/api/users/${target.id}/status`, { data: { status: 'INACTIVE' } });
    await apiCreateUser(page, { role: 'ADMIN' });
    await apiCreateUser(page, { role: 'USER' });
    await page.reload();

    await page.getByPlaceholder('Search by name or email...').fill(token);
    await page.locator('select').filter({ hasText: 'All statuses' }).selectOption('INACTIVE');
    await page.locator('select').filter({ hasText: 'All roles' }).selectOption('ADMIN');
    await expect(rowFor(page, target.email)).toBeVisible();
  });

  test('changing search resets to page one', async ({ page }) => {
    const token = unique();
    await apiCreateUser(page, { name: `Page Reset ${token}` });
    for (let i = 0; i < 12; i += 1) await apiCreateUser(page);
    await page.reload();

    await page.getByRole('button', { name: 'Next page' }).click();
    await expect(page.locator('span').filter({ hasText: /^\d+ \/ \d+$/ })).toContainText('2 /');

    await page.getByPlaceholder('Search by name or email...').fill(token);
    // If the page had not reset to 1, the single matching result would not appear on page 2.
    await expect(rowFor(page, `Page Reset ${token}`)).toBeVisible();
  });

  test('pagination shows ten per page', async ({ page }) => {
    const before = await page.request.get('/api/users?limit=1');
    const beforeBody = await before.json();
    const beforeTotal = beforeBody.data.meta.total;
    for (let i = 0; i < 12; i += 1) {
      await apiCreateUser(page, { name: `Page User ${unique()}` });
    }
    await page.reload();

    const expectedTotal = beforeTotal + 12;
    await expect(page.getByText(new RegExp(`Showing 10 of ${expectedTotal} users`))).toBeVisible();
  });

  test('pagination navigates to next and previous page', async ({ page }) => {
    const before = await page.request.get('/api/users?limit=1');
    const beforeBody = await before.json();
    const beforeTotal = beforeBody.data.meta.total;
    for (let i = 0; i < 12; i += 1) await apiCreateUser(page);
    await page.reload();

    const expectedTotal = beforeTotal + 12;
    await expect(page.getByText(new RegExp(`Showing 10 of ${expectedTotal} users`))).toBeVisible();

    const next = page.getByRole('button', { name: 'Next page' });
    await expect(next).toBeEnabled();
    await next.click();
    await expect(page.locator('span').filter({ hasText: /^\d+ \/ \d+$/ })).toContainText('2 /');

    const prev = page.getByRole('button', { name: 'Previous page' });
    await expect(prev).toBeEnabled();
    await prev.click();
    await expect(page.locator('span').filter({ hasText: /^\d+ \/ \d+$/ })).toContainText('1 /');
  });
});
