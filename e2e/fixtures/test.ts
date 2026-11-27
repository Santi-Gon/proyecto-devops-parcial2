import { test as base } from '@playwright/test';
import type { Page } from '@playwright/test';
import { WorkerEnvironment } from './workerEnv';

export const test = base.extend<
  { regularUserPage: Page },
  { workerEnv: WorkerEnvironment; regularUserStorageState: string }
>({
  baseURL: async ({ workerEnv }, use) => {
    await use(workerEnv.frontendUrl);
  },

  storageState: async ({ workerEnv }, use) => {
    await use(workerEnv.adminStorageStatePath);
  },

  regularUserPage: async ({ browser, workerEnv }, use) => {
    const context = await browser.newContext({
      baseURL: workerEnv.frontendUrl,
      storageState: workerEnv.regularUserStorageStatePath,
    });
    const page = await context.newPage();
    await use(page);
    await context.close();
  },

  workerEnv: [
    async ({}, use, workerInfo) => {
      const env = new WorkerEnvironment(workerInfo.parallelIndex);
      await env.start();
      await use(env);
      await env.stop();
    },
    { scope: 'worker' },
  ],

  regularUserStorageState: [
    async ({ workerEnv }, use) => {
      await use(workerEnv.regularUserStorageStatePath);
    },
    { scope: 'worker' },
  ],
});

export { expect } from '@playwright/test';
