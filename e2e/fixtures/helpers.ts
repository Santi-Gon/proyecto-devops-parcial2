import { expect, type Page, type Locator } from '@playwright/test';

export function unique(prefix = 'e2e'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export interface ApiUser {
  id: number;
  name: string;
  email: string;
  role: string;
  status: string;
}

export async function apiCreateUser(
  page: Page,
  overrides: Record<string, string> = {},
): Promise<ApiUser> {
  const token = unique();
  const data = {
    name: `E2E User ${token}`,
    email: `${token}@test.local`,
    password: 'Passw0rd1',
    role: 'USER',
    ...overrides,
  };
  const res = await page.request.post('/api/users', { data });
  expect(res.status()).toBe(201);
  const body = await res.json();
  expect(body.statusCode).toBe(201);
  return body.data.user;
}

export async function apiDeactivateUser(page: Page, id: number): Promise<void> {
  const res = await page.request.patch(`/api/users/${id}/status`, { data: { status: 'INACTIVE' } });
  expect(res.status()).toBe(200);
}

export function rowFor(page: Page, text: string): Locator {
  return page.locator('tbody tr').filter({ hasText: text });
}

export async function openCreateModal(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'New user' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  return dialog;
}

export async function openEditModalFor(page: Page, text: string): Promise<Locator> {
  const row = rowFor(page, text);
  await row.getByRole('button', { name: 'Edit user' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  return dialog;
}

export async function fillUserForm(
  dialog: Locator,
  user: { name: string; email: string; password?: string; role?: string },
): Promise<void> {
  await dialog.locator('input[name="name"]').fill(user.name);
  await dialog.locator('input[name="email"]').fill(user.email);
  await dialog.locator('select[name="role"]').selectOption(user.role || 'USER');
  const passwordInput = dialog.locator('input[name="password"]');
  if ((await passwordInput.count()) > 0) {
    await passwordInput.fill(user.password ?? 'Passw0rd1');
  }
}

export async function loginAs(page: Page, email: string, password: string): Promise<void> {
  await page.goto('/login');
  await page.getByPlaceholder('admin@uteq.edu.mx').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible();
}
