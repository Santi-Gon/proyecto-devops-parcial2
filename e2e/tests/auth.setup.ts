import { test as setup, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

const authDir = path.join(__dirname, '..', '.auth');
const authFile = path.join(authDir, 'admin.json');

setup('authenticate as admin', async ({ page }) => {
  fs.mkdirSync(authDir, { recursive: true });
  await page.goto('/login');
  await page.getByPlaceholder('admin@uteq.edu.mx').fill('admin@uteq.edu.mx');
  await page.locator('input[type="password"]').fill('Admin1234');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible();
  await page.context().storageState({ path: authFile });
});