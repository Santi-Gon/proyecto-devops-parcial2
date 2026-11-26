import { test, expect, type Page } from '@playwright/test';

function unique(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

interface ApiUser {
  id: number;
  name: string;
  email: string;
  role: string;
  status: string;
}

async function apiCreateUser(page: Page, overrides: Record<string, string> = {}): Promise<ApiUser> {
  const token = unique();
  const data = {
    name: `E2E User ${token}`,
    email: `e2e-${token}@test.local`,
    password: 'Passw0rd1',
    role: 'USER',
    ...overrides,
  };
  const res = await page.request.post('/api/users', { data });
  expect(res.status()).toBe(201);
  const body = await res.json();
  expect(body.statusCode).toBe(201);
  return body.data.user as ApiUser;
}

function rowFor(page: Page, email: string) {
  return page.locator('tbody tr').filter({ hasText: email });
}

async function openCreateModal(page: Page) {
  await page.getByRole('button', { name: 'New user' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  return dialog;
}

async function fillCreateForm(
  dialog: ReturnType<Page['getByRole']>,
  user: { name: string; email: string; password?: string; role?: string },
) {
  await dialog.locator('input[name="name"]').fill(user.name);
  await dialog.locator('input[name="email"]').fill(user.email);
  await dialog.locator('select[name="role"]').selectOption(user.role || 'USER');
  await dialog.locator('input[name="password"]').fill(user.password ?? 'Passw0rd1');
}

test.describe('user CRUD through the UI', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible();
  });

  test('creates a user via the modal and shows it in the table', async ({ page }) => {
    const token = unique();
    const email = `e2e-create-${token}@test.local`;
    const dialog = await openCreateModal(page);
    await fillCreateForm(dialog, { name: `Created ${token}`, email });
    await dialog.getByRole('button', { name: 'Create user' }).click();

    await expect(dialog).toBeHidden();
    const row = rowFor(page, email);
    await expect(row).toBeVisible();
    await expect(row).toContainText(`Created ${token}`);
    await expect(row.locator('.badge-active')).toBeVisible();
  });

  test('shows backend validation error when creating with a weak password', async ({ page }) => {
    const dialog = await openCreateModal(page);
    await fillCreateForm(dialog, {
      name: 'Weak Password',
      email: `e2e-weak-${unique()}@test.local`,
      password: 'abc',
    });
    await dialog.getByRole('button', { name: 'Create user' }).click();

    await expect(page.getByText(/Password must be at least 8 characters/)).toBeVisible();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
  });

  test('shows duplicate email error (HTTP 409) when creating', async ({ page }) => {
    const existing = await apiCreateUser(page);
    const dialog = await openCreateModal(page);
    await fillCreateForm(dialog, { name: 'Duplicate Email', email: existing.email });
    await dialog.getByRole('button', { name: 'Create user' }).click();

    await expect(page.getByText(/already exists/)).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
  });

  test('edits a user name through the edit modal', async ({ page }) => {
    const user = await apiCreateUser(page);
    await page.reload();
    const row = rowFor(page, user.email);
    await expect(row).toBeVisible();

    await row.getByRole('button', { name: 'Edit user' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Edit user' })).toBeVisible();
    const newName = `Renamed ${unique()}`;
    await dialog.locator('input[name="name"]').fill(newName);
    await dialog.getByRole('button', { name: 'Save changes' }).click();

    await expect(dialog).toBeHidden();
    await expect(rowFor(page, user.email)).toContainText(newName);
  });

  test('search filters the table by name or email', async ({ page }) => {
    const token = unique();
    const match = await apiCreateUser(page, { name: `Searchable ${token}` });
    const other = await apiCreateUser(page);
    await page.reload();

    const search = page.getByPlaceholder('Search by name or email...');
    await search.fill(token);
    await expect(rowFor(page, match.email)).toBeVisible();
    await expect(rowFor(page, other.email)).toBeHidden();

    await search.fill(other.email);
    await expect(rowFor(page, other.email)).toBeVisible();
    await expect(rowFor(page, match.email)).toBeHidden();
  });

  test('status filter shows only matching users', async ({ page }) => {
    const user = await apiCreateUser(page);
    const deact = await page.request.patch(`/api/users/${user.id}/status`, { data: { status: 'INACTIVE' } });
    expect(deact.status()).toBe(200);
    await page.reload();

    const statusSelect = page.locator('select').filter({ hasText: 'All statuses' });
    await statusSelect.selectOption('INACTIVE');
    await expect(rowFor(page, user.email)).toBeVisible();

    await statusSelect.selectOption('ACTIVE');
    await expect(rowFor(page, user.email)).toBeHidden();
  });

  test('role filter shows only matching users', async ({ page }) => {
    const adminUser = await apiCreateUser(page, { role: 'ADMIN' });
    await page.reload();

    const roleSelect = page.locator('select').filter({ hasText: 'All roles' });
    await roleSelect.selectOption('ADMIN');
    await expect(rowFor(page, adminUser.email)).toBeVisible();

    await roleSelect.selectOption('USER');
    await expect(rowFor(page, adminUser.email)).toBeHidden();
  });

  test('status toggle deactivates and reactivates a user', async ({ page }) => {
    const user = await apiCreateUser(page);
    await page.reload();
    const row = rowFor(page, user.email);
    await expect(row.locator('.badge-active')).toBeVisible();

    await row.getByRole('button', { name: 'Deactivate user' }).click();
    await expect(row.locator('.badge-inactive')).toBeVisible();

    await row.getByRole('button', { name: 'Activate user' }).click();
    await expect(row.locator('.badge-active')).toBeVisible();
  });

  test('soft delete sets INACTIVE, keeps the row, and persists across reload', async ({ page }) => {
    const user = await apiCreateUser(page);
    await page.reload();
    const row = rowFor(page, user.email);
    await expect(row.locator('.badge-active')).toBeVisible();

    page.once('dialog', (dialog) => dialog.accept());
    await row.getByRole('button', { name: 'Soft delete user' }).click();
    await expect(row.locator('.badge-inactive')).toBeVisible();

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible();
    const reloadedRow = rowFor(page, user.email);
    await expect(reloadedRow).toBeVisible();
    await expect(reloadedRow.locator('.badge-inactive')).toBeVisible();

    const apiRes = await page.request.get(`/api/users/${user.id}`);
    expect(apiRes.status()).toBe(200);
    const body = await apiRes.json();
    expect(body.statusCode).toBe(200);
    expect(body.data.user.status).toBe('INACTIVE');
  });

  test('pagination shows 10 per page and navigates to page 2', async ({ page }) => {
    for (let i = 0; i < 12; i += 1) {
      await apiCreateUser(page, { name: `Page User ${unique()}` });
    }
    await page.reload();

    await expect(page.getByText(/Showing 10 of \d+ users/)).toBeVisible();
    const next = page.getByRole('button', { name: 'Next page' });
    await expect(next).toBeEnabled();
    await next.click();

    await expect(page.locator('span').filter({ hasText: /^\d+ \/ \d+$/ })).toContainText('2 /');
    await expect(page.getByRole('button', { name: 'Previous page' })).toBeEnabled();
  });
});