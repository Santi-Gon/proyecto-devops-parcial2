import { test, expect } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

const passwordInput = (page: import('@playwright/test').Page) => page.locator('form input').nth(1);

test.describe('login page UX', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
  });

  test('password visibility toggle switches between eye and eye-off', async ({ page }) => {
    const input = passwordInput(page);
    await input.fill('Secret123');
    await expect(input).toHaveAttribute('type', 'password');

    const showButton = page.getByRole('button', { name: 'Show password' });
    await expect(showButton).toBeVisible();
    await showButton.click();

    await expect(input).toHaveAttribute('type', 'text');
    await expect(input).toHaveValue('Secret123');
    const hideButton = page.getByRole('button', { name: 'Hide password' });
    await expect(hideButton).toBeVisible();

    await hideButton.click();
    await expect(input).toHaveAttribute('type', 'password');
    await expect(page.getByRole('button', { name: 'Show password' })).toBeVisible();
  });

  test('live password rule indicators update as the user types', async ({ page }) => {
    const input = passwordInput(page);
    const rule = (label: string) => page.locator('li').filter({ hasText: label });

    await input.fill('abc');
    await expect(rule('At least 8 characters')).not.toHaveClass(/text-emerald-700/);
    await expect(rule('One uppercase letter')).not.toHaveClass(/text-emerald-700/);
    await expect(rule('One lowercase letter')).toHaveClass(/text-emerald-700/);
    await expect(rule('One number')).not.toHaveClass(/text-emerald-700/);

    await input.fill('Abcdef12');
    await expect(rule('At least 8 characters')).toHaveClass(/text-emerald-700/);
    await expect(rule('One uppercase letter')).toHaveClass(/text-emerald-700/);
    await expect(rule('One lowercase letter')).toHaveClass(/text-emerald-700/);
    await expect(rule('One number')).toHaveClass(/text-emerald-700/);
  });

  test('shows live email validation feedback and disables submit until valid', async ({ page }) => {
    const email = page.getByPlaceholder('admin@uteq.edu.mx');
    const submit = page.getByRole('button', { name: 'Sign in' });

    await email.fill('not-an-email');
    await expect(page.getByText('Please enter a valid email.')).toBeVisible();
    await expect(submit).toBeDisabled();

    await email.fill('admin@uteq.edu.mx');
    await passwordInput(page).fill('Abcdef12');
    await expect(page.getByText('Please enter a valid email.')).toBeHidden();
    await expect(submit).toBeEnabled();
  });

  test('login failure shows the backend error and stays on the login page', async ({ page }) => {
    await page.getByPlaceholder('admin@uteq.edu.mx').fill('admin@uteq.edu.mx');
    await passwordInput(page).fill('WrongPass1');
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page.getByText('Invalid email or password.')).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  });

  test('login success lands on the users page', async ({ page }) => {
    await page.getByPlaceholder('admin@uteq.edu.mx').fill('admin@uteq.edu.mx');
    await passwordInput(page).fill('Admin1234');
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible();
    await expect(page.getByText('Signed in as Administrator')).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
  });
});