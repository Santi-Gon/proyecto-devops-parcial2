import { defineConfig, devices } from '@playwright/test';
import path from 'path';

const PORT_BACKEND = 3000;
const PORT_FRONTEND = 5173;

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  workers: 2,
  retries: process.env.CI ? 1 : 0,
  forbidOnly: !!process.env.CI,
  reporter: [['list'], ['html', { open: 'never' }]],
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: `http://localhost:${PORT_FRONTEND}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [
    {
      name: 'setup',
      testMatch: /auth\.setup\.ts/,
    },
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        storageState: path.join(__dirname, '.auth', 'admin.json'),
      },
      dependencies: ['setup'],
    },
  ],
  webServer: [
    {
      command: 'npm run start',
      cwd: path.resolve(__dirname, '..', 'backend'),
      url: `http://localhost:${PORT_BACKEND}/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: {
        NODE_ENV: 'test',
        PORT: String(PORT_BACKEND),
        DB_PATH: './data/e2e.db',
        SESSION_SECRET: 'e2e-test-secret',
        ADMIN_EMAIL: 'admin@uteq.edu.mx',
        ADMIN_PASSWORD: 'Admin1234',
        ADMIN_NAME: 'Administrator',
        OTEL_SDK_DISABLED: 'true',
      },
    },
    {
      command: 'npm run dev',
      cwd: path.resolve(__dirname, '..', 'frontend'),
      url: `http://localhost:${PORT_FRONTEND}`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
});