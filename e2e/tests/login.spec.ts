import { type Page } from '@playwright/test';
import { test, expect } from '../fixtures/test';

test.use({ storageState: { cookies: [], origins: [] } });

function passwordInput(page: Page) {
  return page.locator('form input').nth(1);
}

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

  test('live email validation feedback appears for invalid email', async ({ page }) => {
    const email = page.getByPlaceholder('admin@uteq.edu.mx');
    await email.fill('not-an-email');
    await expect(page.getByText('Please enter a valid email.')).toBeVisible();
    await email.fill('valid@example.com');
    await expect(page.getByText('Please enter a valid email.')).toBeHidden();
  });

  test('submit is disabled until email and password are valid', async ({ page }) => {
    const email = page.getByPlaceholder('admin@uteq.edu.mx');
    const submit = page.getByRole('button', { name: 'Sign in' });
    await expect(submit).toBeDisabled();
    await email.fill('admin@uteq.edu.mx');
    await expect(submit).toBeDisabled();
    await passwordInput(page).fill('Abcdef12');
    await expect(submit).toBeEnabled();
  });

  test('empty password keeps submit disabled', async ({ page }) => {
    await page.getByPlaceholder('admin@uteq.edu.mx').fill('admin@uteq.edu.mx');
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeDisabled();
  });

  test('invalid email format keeps submit disabled', async ({ page }) => {
    await page.getByPlaceholder('admin@uteq.edu.mx').fill('bad-email');
    await passwordInput(page).fill('Abcdef12');
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeDisabled();
  });

  test('login failure shows the backend error and stays on the login page', async ({ page }) => {
    await page.getByPlaceholder('admin@uteq.edu.mx').fill('admin@uteq.edu.mx');
    await passwordInput(page).fill('WrongPass1');
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page.getByText('Invalid email or password.')).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  });

  test('login success lands on the users page', async ({ page, workerEnv }) => {
    await page.getByPlaceholder('admin@uteq.edu.mx').fill(workerEnv.adminEmail);
    await passwordInput(page).fill(workerEnv.adminPassword);
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible();
    await expect(page.getByText('Signed in as Administrator')).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
  });

  test('submit shows loading spinner while authenticating', async ({ page, workerEnv }) => {
    await page.getByPlaceholder('admin@uteq.edu.mx').fill(workerEnv.adminEmail);
    await passwordInput(page).fill(workerEnv.adminPassword);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.locator('button .animate-spin')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible();
  });

  test('password visibility preserves value after toggling twice', async ({ page }) => {
    const input = passwordInput(page);
    await input.fill('MyP4ssw0rd');
    await page.getByRole('button', { name: 'Show password' }).click();
    await page.getByRole('button', { name: 'Hide password' }).click();
    await expect(input).toHaveValue('MyP4ssw0rd');
  });
});
