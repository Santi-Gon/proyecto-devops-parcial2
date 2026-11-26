'use strict';

const request = require('supertest');
const { createTestApp, expectStatus } = require('./helpers/testApp');

const { app, cleanup } = createTestApp('health');

afterAll(async () => {
  await cleanup();
});

describe('GET /health', () => {
  it('returns 200 with healthy database and matching statusCode', async () => {
    const res = await request(app).get('/health');
    expectStatus(res, 200);
    expect(res.body.data.healthy).toBe(true);
    expect(typeof res.body.data.timestamp).toBe('string');
    expect(typeof res.body.data.uptime).toBe('number');
    expect(res.body.error).toBeNull();
  });
});

describe('Unknown routes', () => {
  it('returns 404 JSON with matching statusCode', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expectStatus(res, 404);
    expect(res.body.data).toBeNull();
    expect(typeof res.body.error).toBe('string');
  });
});