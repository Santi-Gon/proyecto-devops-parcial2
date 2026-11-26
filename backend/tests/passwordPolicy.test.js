'use strict';

const request = require('supertest');
const { createTestApp, expectStatus, loginAdmin } = require('./helpers/testApp');
const { validatePassword } = require('../src/middleware/validation');

const { app, cleanup } = createTestApp('password-policy');

let adminAgent;

beforeAll(async () => {
  adminAgent = await loginAdmin(app, request);
});

afterAll(async () => {
  await cleanup();
});

const WEAK_PASSWORDS = [
  ['too short', 'Ab1'],
  ['no uppercase', 'abcdefg1'],
  ['no lowercase', 'ABCDEFG1'],
  ['no number', 'Abcdefgh'],
];

describe('password policy unit checks', () => {
  it.each(WEAK_PASSWORDS)('rejects password with %s', (_label, password) => {
    expect(validatePassword(password)).toBe(false);
  });

  it('accepts a compliant password', () => {
    expect(validatePassword('Passw0rd1')).toBe(true);
  });

  it('rejects non-string values', () => {
    expect(validatePassword(undefined)).toBe(false);
    expect(validatePassword(12345678)).toBe(false);
  });
});

describe('password policy on user creation', () => {
  it.each(WEAK_PASSWORDS)('returns 400 creating a user with %s', async (_label, password) => {
    const res = await adminAgent
      .post('/api/users')
      .send({ name: 'Weak Password', email: `weak-${_label.replace(/\s+/g, '-')}@test.local`, password });
    expectStatus(res, 400);
    expect(res.body.error).toMatch(/Password must be at least 8 characters/);
  });

  it('creates a user with a compliant password', async () => {
    const res = await adminAgent
      .post('/api/users')
      .send({ name: 'Strong Password', email: 'strong@test.local', password: 'Passw0rd1' });
    expectStatus(res, 201);
    expect(res.body.data.user).not.toHaveProperty('passwordHash');
  });
});

describe('password policy on login', () => {
  it.each(WEAK_PASSWORDS)('returns 401 logging in with %s', async (_label, password) => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'strong@test.local', password });
    expectStatus(res, 401);
  });

  it('returns 400 for an empty password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'strong@test.local', password: '' });
    expectStatus(res, 400);
  });
});

describe('password policy on profile update', () => {
  it('PATCH does not accept a weak password as a new credential', async () => {
    const created = await adminAgent
      .post('/api/users')
      .send({ name: 'Update Target', email: 'update-target@test.local', password: 'Passw0rd1' });
    expectStatus(created, 201);
    const id = created.body.data.user.id;

    const patched = await adminAgent
      .patch(`/api/users/${id}`)
      .send({ name: 'Updated Name', password: 'weak' });
    expectStatus(patched, 200);
    expect(patched.body.data.user.name).toBe('Updated Name');

    const weakLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'update-target@test.local', password: 'weak' });
    expectStatus(weakLogin, 401);

    const originalLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'update-target@test.local', password: 'Passw0rd1' });
    expectStatus(originalLogin, 200);
  });
});