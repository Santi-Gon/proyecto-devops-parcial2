'use strict';

const request = require('supertest');
const { createTestApp, expectStatus, loginAdmin } = require('./helpers/testApp');

const { app, cleanup } = createTestApp('authz');

let adminAgent;
let userAgent;
let userId;
let otherUserId;

beforeAll(async () => {
  adminAgent = await loginAdmin(app, request);

  const created = await adminAgent.post('/api/users').send({
    name: 'Regular User',
    email: 'user@test.local',
    password: 'Passw0rd1',
    role: 'USER',
  });
  expectStatus(created, 201);
  userId = created.body.data.user.id;

  const other = await adminAgent.post('/api/users').send({
    name: 'Other User',
    email: 'other@test.local',
    password: 'Passw0rd1',
    role: 'USER',
  });
  expectStatus(other, 201);
  otherUserId = other.body.data.user.id;

  userAgent = request.agent(app);
  const login = await userAgent
    .post('/api/auth/login')
    .send({ email: 'user@test.local', password: 'Passw0rd1' });
  expectStatus(login, 200);
});

afterAll(async () => {
  await cleanup();
});

describe('unauthenticated access returns 401', () => {
  const cases = [
    ['get', '/api/users'],
    ['post', '/api/users'],
    ['get', '/api/users/1'],
    ['patch', '/api/users/1'],
    ['patch', '/api/users/1/status'],
    ['delete', '/api/users/1'],
    ['get', '/api/auth/me'],
    ['post', '/api/auth/logout'],
  ];

  it.each(cases)('%s %s', async (method, url) => {
    const res = await request(app)[method](url).send({});
    expectStatus(res, 401);
  });
});

describe('USER role cannot access admin-only endpoints (403)', () => {
  it('cannot list users', async () => {
    const res = await userAgent.get('/api/users');
    expectStatus(res, 403);
  });

  it('cannot create users', async () => {
    const res = await userAgent.post('/api/users').send({
      name: 'Hack', email: 'hack@test.local', password: 'Passw0rd1',
    });
    expectStatus(res, 403);
  });

  it('cannot update user status', async () => {
    const res = await userAgent.patch(`/api/users/${otherUserId}/status`).send({ status: 'INACTIVE' });
    expectStatus(res, 403);
  });

  it('cannot soft delete users', async () => {
    const res = await userAgent.delete(`/api/users/${otherUserId}`);
    expectStatus(res, 403);
  });
});

describe('self-or-admin profile access', () => {
  it('USER can read own profile', async () => {
    const res = await userAgent.get(`/api/users/${userId}`);
    expectStatus(res, 200);
    expect(res.body.data.user.email).toBe('user@test.local');
  });

  it('USER cannot read another profile (403)', async () => {
    const res = await userAgent.get(`/api/users/${otherUserId}`);
    expectStatus(res, 403);
  });

  it('USER can update own name', async () => {
    const res = await userAgent.patch(`/api/users/${userId}`).send({ name: 'Renamed Self' });
    expectStatus(res, 200);
    expect(res.body.data.user.name).toBe('Renamed Self');
  });

  it('USER cannot update another profile (403)', async () => {
    const res = await userAgent.patch(`/api/users/${otherUserId}`).send({ name: 'Hacked' });
    expectStatus(res, 403);
  });

  it('USER cannot change own role (403)', async () => {
    const res = await userAgent.patch(`/api/users/${userId}`).send({ role: 'ADMIN' });
    expectStatus(res, 403);
  });

  it('ADMIN can read and update any profile', async () => {
    const read = await adminAgent.get(`/api/users/${otherUserId}`);
    expectStatus(read, 200);
    const patch = await adminAgent.patch(`/api/users/${otherUserId}`).send({ name: 'Admin Edited' });
    expectStatus(patch, 200);
    expect(patch.body.data.user.name).toBe('Admin Edited');
  });
});