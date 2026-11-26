'use strict';

const request = require('supertest');
const { createTestApp, expectStatus, loginAdmin, ADMIN_EMAIL, ADMIN_PASSWORD } = require('./helpers/testApp');

const { app, db, cleanup } = createTestApp('auth');

let adminAgent;

beforeAll(async () => {
  adminAgent = await loginAdmin(app, request);
});

afterAll(async () => {
  await cleanup();
});

describe('POST /api/auth/login', () => {
  it('logs in with valid credentials, sets session cookie and returns public user', async () => {
    const agent = request.agent(app);
    const res = await agent
      .post('/api/auth/login')
      .send({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
    expectStatus(res, 200);
    expect(res.headers['set-cookie']).toBeDefined();
    expect(res.headers['set-cookie'].join(';')).toContain('connect.sid');
    const user = res.body.data.user;
    expect(user.email).toBe(ADMIN_EMAIL);
    expect(user.role).toBe('ADMIN');
    expect(user.status).toBe('ACTIVE');
    expect(user).not.toHaveProperty('passwordHash');
    expect(user).not.toHaveProperty('password');

    const me = await agent.get('/api/auth/me');
    expectStatus(me, 200);
    expect(me.body.data.user.id).toBe(user.id);
  });

  it('rejects a wrong password with 401', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: ADMIN_EMAIL, password: 'WrongPass1' });
    expectStatus(res, 401);
    expect(res.body.data).toBeNull();
  });

  it('rejects an unknown email with 401', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@test.local', password: ADMIN_PASSWORD });
    expectStatus(res, 401);
  });

  it('rejects an INACTIVE user with 401 even with correct password', async () => {
    const created = await adminAgent
      .post('/api/users')
      .send({ name: 'Inactive Person', email: 'inactive@test.local', password: 'Passw0rd1' });
    expectStatus(created, 201);
    const id = created.body.data.user.id;

    const deactivated = await adminAgent.patch(`/api/users/${id}/status`).send({ status: 'INACTIVE' });
    expectStatus(deactivated, 200);
    expect(db.prepare('SELECT status FROM users WHERE id = ?').get(id).status).toBe('INACTIVE');

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'inactive@test.local', password: 'Passw0rd1' });
    expectStatus(res, 401);
  });

  it('returns 400 when email or password is missing', async () => {
    const res = await request(app).post('/api/auth/login').send({});
    expectStatus(res, 400);
  });

  it('returns 400 for a malformed email', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'not-an-email', password: ADMIN_PASSWORD });
    expectStatus(res, 400);
  });
});

describe('GET /api/auth/me', () => {
  it('returns 401 without a session', async () => {
    const res = await request(app).get('/api/auth/me');
    expectStatus(res, 401);
  });

  it('returns the authenticated user with a session', async () => {
    const res = await adminAgent.get('/api/auth/me');
    expectStatus(res, 200);
    expect(res.body.data.user.email).toBe(ADMIN_EMAIL);
  });
});

describe('POST /api/auth/logout', () => {
  it('returns 401 without a session', async () => {
    const res = await request(app).post('/api/auth/logout');
    expectStatus(res, 401);
  });

  
  it('destroys the session so subsequent /me calls return 401', async () => {
    const agent = request.agent(app);
    const login = await agent
      .post('/api/auth/login')
      .send({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
    expectStatus(login, 200);

    const logout = await agent.post('/api/auth/logout');
    expectStatus(logout, 200);

    const me = await agent.get('/api/auth/me');
    expectStatus(me, 401);
  });
});