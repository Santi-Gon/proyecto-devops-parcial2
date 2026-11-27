import { test, expect } from '../fixtures/test';

test.describe('accessibility and responsive smoke', () => {
  test.describe('unauthenticated flows', () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test('login page is fully keyboard operable', async ({ page }) => {
      await page.goto('/login');
      await expect(page.getByPlaceholder('admin@uteq.edu.mx')).toBeFocused();
      await page.keyboard.type('admin@uteq.edu.mx');
      await page.keyboard.press('Tab');
      await page.keyboard.type('Admin1234');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
      await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible();
    });

    test('form inputs have visible labels', async ({ page }) => {
      await page.goto('/login');
      await expect(page.getByText('Email', { exact: true })).toBeVisible();
      await expect(page.locator('input[type="email"]')).toBeVisible();
      await expect(page.getByText('Password', { exact: true })).toBeVisible();
      await expect(page.locator('input[type="password"]').first()).toBeVisible();
    });

    test('narrow viewport keeps the login card within the viewport', async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 667 });
      await page.goto('/login');
      const card = page.locator('.glass-card').first();
      const box = await card.boundingBox();
      expect(box!.width).toBeLessThanOrEqual(375);
    });
  });

  test.describe('authenticated flows', () => {
    test('create modal first input is focusable and editable', async ({ page }) => {
      await page.goto('/');
      await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible();
      await page.getByRole('button', { name: 'New user' }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await dialog.locator('input[name="name"]').focus();
      await expect(dialog.locator('input[name="name"]')).toBeFocused();
      await page.keyboard.type('Keyboard User');
      await expect(dialog.locator('input[name="name"]')).toHaveValue('Keyboard User');
      await dialog.getByRole('button', { name: 'Cancel' }).press('Enter');
      await expect(dialog).toBeHidden();
    });

    test('modal close button has an accessible name', async ({ page }) => {
      await page.goto('/');
      await page.getByRole('button', { name: 'New user' }).click();
      await expect(page.getByRole('button', { name: 'Close' })).toBeVisible();
    });

    test('narrow viewport users page does not overflow horizontally', async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 667 });
      await page.goto('/');
      const width = await page.evaluate(() => document.documentElement.scrollWidth);
      const clientWidth = await page.evaluate(() => document.documentElement.clientWidth);
      expect(width).toBeLessThanOrEqual(clientWidth);
    });
  });
});
