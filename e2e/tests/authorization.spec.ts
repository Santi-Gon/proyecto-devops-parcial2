import { test, expect } from '../fixtures/test';

test.describe('browser authorization', () => {
  test.describe('unauthenticated requests', () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test('unauthenticated API requests return 401', async ({ page }) => {
      const res = await page.request.get('/api/users');
      expect(res.status()).toBe(401);
      const body = await res.json();
      expect(body.statusCode).toBe(401);
    });
  });

  test.describe('as regular user', () => {
    test('regular user cannot access the users list', async ({ regularUserPage }) => {
      await regularUserPage.goto('/');
      await expect(
        regularUserPage.getByText(/Insufficient permissions|Failed to load users/),
      ).toBeVisible();
    });

    test('regular user sees create controls but the API denies creation', async ({ regularUserPage }) => {
      await regularUserPage.goto('/');
      await regularUserPage.getByRole('button', { name: 'New user' }).click();
      const dialog = regularUserPage.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await dialog.locator('input[name="name"]').fill('Unauthorized');
      await dialog.locator('input[name="email"]').fill(`${Date.now()}@test.local`);
      await dialog.locator('select[name="role"]').selectOption('USER');
      await dialog.locator('input[name="password"]').fill('Passw0rd1');
      await dialog.getByRole('button', { name: 'Create user' }).click();
      await expect(regularUserPage.getByText(/Insufficient permissions|Forbidden/)).toBeVisible();
    });

    test('regular user cannot toggle status of another user', async ({ regularUserPage, workerEnv }) => {
      const target = await workerEnv.apiCreateUser({ role: 'USER' });
      const res = await regularUserPage.request.patch(`/api/users/${target.id}/status`, {
        data: { status: 'INACTIVE' },
      });
      expect(res.status()).toBe(403);
    });

    test('regular user cannot soft delete another user', async ({ regularUserPage, workerEnv }) => {
      const target = await workerEnv.apiCreateUser({ role: 'USER' });
      const res = await regularUserPage.request.delete(`/api/users/${target.id}`);
      expect(res.status()).toBe(403);
    });

    test('regular user can edit their own name', async ({ regularUserPage }) => {
      const me = await regularUserPage.request.get('/api/auth/me');
      const meBody = await me.json();
      const id = meBody.data.user.id;
      const res = await regularUserPage.request.patch(`/api/users/${id}`, {
        data: { name: 'Updated Name' },
      });
      expect(res.status()).toBe(200);
      const body = await res.json();
      expect(body.data.user.name).toBe('Updated Name');
    });

    test('regular user cannot change their own role', async ({ regularUserPage }) => {
      const me = await regularUserPage.request.get('/api/auth/me');
      const meBody = await me.json();
      const id = meBody.data.user.id;
      const res = await regularUserPage.request.patch(`/api/users/${id}`, {
        data: { role: 'ADMIN' },
      });
      expect(res.status()).toBe(403);
    });
  });
});
