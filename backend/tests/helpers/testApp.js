'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const ADMIN_EMAIL = 'admin@test.local';
const ADMIN_PASSWORD = 'Admin1234';

function createTestApp(label) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `jest-${label}-`));
  process.env.NODE_ENV = 'test';
  process.env.DB_PATH = path.join(dir, 'app.db');
  process.env.ADMIN_EMAIL = ADMIN_EMAIL;
  process.env.ADMIN_PASSWORD = ADMIN_PASSWORD;
  process.env.ADMIN_NAME = 'Test Admin';
  process.env.SESSION_SECRET = 'test-secret';
  delete process.env.FRONTEND_URL;

  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});

  const { initSchema } = require('../../src/db/schema');
  const { seedAdmin } = require('../../src/db/seed');
  const app = require('../../src/app');
  const db = require('../../src/db');

  initSchema();
  seedAdmin();

  async function cleanup() {
    try {
      const { loggerProvider } = require('../../src/observability/otel');
      await loggerProvider.shutdown();
    } catch (_err) { /* ignore */ }
    try { db.close(); } catch (_err) { /* ignore */ }
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_err) { /* ignore */ }
  }

  return { app, db, dir, cleanup, ADMIN_EMAIL, ADMIN_PASSWORD };
}

function expectStatus(res, expected) {
  expect(res.status).toBe(expected);
  expect(res.body).toHaveProperty('statusCode', expected);
  expect(res.body).toHaveProperty('data');
  expect(res.body).toHaveProperty('error');
}

async function loginAdmin(app, request) {
  const agent = request.agent(app);
  const res = await agent
    .post('/api/auth/login')
    .send({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  expectStatus(res, 200);
  return agent;
}

module.exports = { createTestApp, expectStatus, loginAdmin, ADMIN_EMAIL, ADMIN_PASSWORD };