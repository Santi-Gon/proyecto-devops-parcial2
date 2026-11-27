import { test, expect } from '../fixtures/test';
import {
  unique,
  apiCreateUser,
  openCreateModal,
  openEditModalFor,
  fillUserForm,
  rowFor,
} from '../fixtures/helpers';

test.describe('user CRUD through the UI', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible();
  });

  test('creates a user via the modal and shows it in the table', async ({ page }) => {
    const token = unique();
    const email = `${token}@test.local`;
    const dialog = await openCreateModal(page);
    await fillUserForm(dialog, { name: `Created ${token}`, email });
    await dialog.getByRole('button', { name: 'Create user' }).click();

    await expect(dialog).toBeHidden();
    const row = rowFor(page, email);
    await expect(row).toBeVisible();
    await expect(row).toContainText(`Created ${token}`);
    await expect(row.locator('.badge-active')).toBeVisible();
  });

  test('shows backend validation error when creating with a weak password', async ({ page }) => {
    const dialog = await openCreateModal(page);
    await fillUserForm(dialog, {
      name: 'Weak Password',
      email: `${unique()}@test.local`,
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
    await fillUserForm(dialog, { name: 'Duplicate Email', email: existing.email });
    await dialog.getByRole('button', { name: 'Create user' }).click();

    await expect(page.getByText(/already exists/)).toBeVisible();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
  });

  test('edits a user name through the edit modal', async ({ page }) => {
    const user = await apiCreateUser(page);
    await page.reload();
    const dialog = await openEditModalFor(page, user.email);
    const newName = `Renamed ${unique()}`;
    await dialog.locator('input[name="name"]').fill(newName);
    await dialog.getByRole('button', { name: 'Save changes' }).click();

    await expect(dialog).toBeHidden();
    await expect(rowFor(page, user.email)).toContainText(newName);
  });

  test('edits a user email through the edit modal', async ({ page }) => {
    const user = await apiCreateUser(page);
    await page.reload();
    const dialog = await openEditModalFor(page, user.email);
    const newEmail = `${unique()}@test.local`;
    await dialog.locator('input[name="email"]').fill(newEmail);
    await dialog.getByRole('button', { name: 'Save changes' }).click();

    await expect(dialog).toBeHidden();
    await expect(rowFor(page, newEmail)).toBeVisible();
    await expect(rowFor(page, user.email)).toHaveCount(0);
  });

  test('shows duplicate email error when editing', async ({ page }) => {
    const [first, second] = await Promise.all([apiCreateUser(page), apiCreateUser(page)]);
    await page.reload();
    const dialog = await openEditModalFor(page, first.email);
    await dialog.locator('input[name="email"]').fill(second.email);
    await dialog.getByRole('button', { name: 'Save changes' }).click();

    await expect(page.getByText(/already exists/)).toBeVisible();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
  });

  test('edits a user role through the edit modal', async ({ page }) => {
    const user = await apiCreateUser(page, { role: 'USER' });
    await page.reload();
    const dialog = await openEditModalFor(page, user.email);
    await dialog.locator('select[name="role"]').selectOption('ADMIN');
    await dialog.getByRole('button', { name: 'Save changes' }).click();

    await expect(dialog).toBeHidden();
    await expect(rowFor(page, user.email)).toContainText('ADMIN');
  });

  test('cancel create modal keeps table unchanged', async ({ page }) => {
    const token = unique();
    const email = `${token}@test.local`;
    const dialog = await openCreateModal(page);
    await fillUserForm(dialog, { name: `Canceled ${token}`, email });
    await dialog.getByRole('button', { name: 'Cancel' }).click();

    await expect(dialog).toBeHidden();
    await expect(rowFor(page, email)).toHaveCount(0);
  });

  test('cancel edit modal reverts changes', async ({ page }) => {
    const user = await apiCreateUser(page);
    await page.reload();
    const dialog = await openEditModalFor(page, user.email);
    await dialog.locator('input[name="name"]').fill('Should Not Apply');
    await dialog.getByRole('button', { name: 'Cancel' }).click();

    await expect(dialog).toBeHidden();
    await expect(rowFor(page, user.email)).toContainText(user.name);
  });

  test('create form rejects empty name', async ({ page }) => {
    const dialog = await openCreateModal(page);
    await dialog.locator('input[name="name"]').fill('');
    await dialog.locator('input[name="email"]').fill(`${unique()}@test.local`);
    await dialog.locator('input[name="password"]').fill('Passw0rd1');
    await dialog.getByRole('button', { name: 'Create user' }).click();

    // HTML5 required validation prevents submission, so the modal stays open.
    await expect(dialog).toBeVisible();
  });

  test('edit form rejects invalid email', async ({ page }) => {
    const user = await apiCreateUser(page);
    await page.reload();
    const dialog = await openEditModalFor(page, user.email);
    await dialog.locator('input[name="email"]').fill('not-an-email');
    await dialog.getByRole('button', { name: 'Save changes' }).click();

    // HTML5 type=email validation prevents submission, so the modal stays open.
    await expect(dialog).toBeVisible();
  });

  test('creates a user with ADMIN role', async ({ page }) => {
    const token = unique();
    const email = `${token}@test.local`;
    const dialog = await openCreateModal(page);
    await fillUserForm(dialog, { name: `Admin ${token}`, email, role: 'ADMIN' });
    await dialog.getByRole('button', { name: 'Create user' }).click();

    await expect(dialog).toBeHidden();
    const row = rowFor(page, email);
    await expect(row).toBeVisible();
    await expect(row).toContainText('ADMIN');
  });
});
