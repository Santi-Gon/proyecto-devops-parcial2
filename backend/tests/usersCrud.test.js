'use strict';

const request = require('supertest');
const { createTestApp, expectStatus, loginAdmin } = require('./helpers/testApp');

const { app, db, cleanup } = createTestApp('users-crud');

let adminAgent;

beforeAll(async () => {
  adminAgent = await loginAdmin(app, request);
});

afterAll(async () => {
  await cleanup();
});

function newUser(overrides = {}) {
  return {
    name: 'Jane Doe',
    email: 'jane@test.local',
    password: 'Passw0rd1',
    role: 'USER',
    ...overrides,
  };
}

describe('POST /api/users (create)', () => {
  it('creates a user with 201 and all public fields', async () => {
    const res = await adminAgent.post('/api/users').send(newUser());
    expectStatus(res, 201);
    const user = res.body.data.user;
    expect(user).toEqual(expect.objectContaining({
      id: expect.any(Number),
      name: 'Jane Doe',
      email: 'jane@test.local',
      role: 'USER',
      status: 'ACTIVE',
    }));
    expect(typeof user.createdAt).toBe('string');
    expect(typeof user.updatedAt).toBe('string');
    expect(user).not.toHaveProperty('passwordHash');
    expect(db.prepare('SELECT passwordHash FROM users WHERE id = ?').get(user.id).passwordHash).toBeTruthy();
  });

  it('returns 409 for a duplicate email (case-insensitive)', async () => {
    const res = await adminAgent.post('/api/users').send(newUser({ email: 'JANE@test.local' }));
    expectStatus(res, 409);
    expect(res.body.error).toMatch(/already exists/);
  });

  it('returns 400 for missing name', async () => {
    const res = await adminAgent.post('/api/users').send(newUser({ name: '', email: 'noname@test.local' }));
    expectStatus(res, 400);
  });

  it('returns 400 for invalid email', async () => {
    const res = await adminAgent.post('/api/users').send(newUser({ email: 'bad-email' }));
    expectStatus(res, 400);
  });

  it('returns 400 for invalid role', async () => {
    const res = await adminAgent.post('/api/users').send(newUser({ email: 'badrole@test.local', role: 'SUPERUSER' }));
    expectStatus(res, 400);
  });
});

describe('GET /api/users/:id', () => {
  it('returns the user by id', async () => {
    const created = await adminAgent.post('/api/users').send(newUser({ email: 'byid@test.local' }));
    expectStatus(created, 201);
    const res = await adminAgent.get(`/api/users/${created.body.data.user.id}`);
    expectStatus(res, 200);
    expect(res.body.data.user.email).toBe('byid@test.local');
  });

  it('returns 404 for a missing user', async () => {
    const res = await adminAgent.get('/api/users/999999');
    expectStatus(res, 404);
  });
});

describe('GET /api/users (list, filters, pagination)', () => {
  beforeAll(async () => {
    for (let i = 1; i <= 12; i += 1) {
      const res = await adminAgent.post('/api/users').send(newUser({
        name: `List User ${i}`,
        email: `list${i}@test.local`,
        role: i % 4 === 0 ? 'ADMIN' : 'USER',
      }));
      expectStatus(res, 201);
    }
    const inactive = await adminAgent.post('/api/users').send(newUser({ name: 'Sleepy User', email: 'sleepy@test.local' }));
    expectStatus(inactive, 201);
    const deact = await adminAgent.patch(`/api/users/${inactive.body.data.user.id}/status`).send({ status: 'INACTIVE' });
    expectStatus(deact, 200);
  });

  it('lists users with pagination meta', async () => {
    const res = await adminAgent.get('/api/users?page=1&limit=5');
    expectStatus(res, 200);
    expect(res.body.data.data).toHaveLength(5);
    expect(res.body.data.meta).toEqual(expect.objectContaining({
      page: 1,
      limit: 5,
      total: expect.any(Number),
      totalPages: expect.any(Number),
    }));
    expect(res.body.data.meta.total).toBeGreaterThanOrEqual(14);
    res.body.data.data.forEach((u) => expect(u).not.toHaveProperty('passwordHash'));
  });

  it('returns disjoint pages ordered by createdAt DESC', async () => {
    const p1 = await adminAgent.get('/api/users?page=1&limit=5');
    const p2 = await adminAgent.get('/api/users?page=2&limit=5');
    expectStatus(p1, 200);
    expectStatus(p2, 200);
    const ids1 = p1.body.data.data.map((u) => u.id);
    const ids2 = p2.body.data.data.map((u) => u.id);
    expect(ids1.filter((id) => ids2.includes(id))).toHaveLength(0);
    expect(p2.body.data.meta.page).toBe(2);
  });

  it('filters by search term on name and email', async () => {
    const byName = await adminAgent.get('/api/users?search=Sleepy');
    expectStatus(byName, 200);
    expect(byName.body.data.data.map((u) => u.email)).toContain('sleepy@test.local');

    const byEmail = await adminAgent.get('/api/users?search=list7@');
    expectStatus(byEmail, 200);
    expect(byEmail.body.data.data).toHaveLength(1);
    expect(byEmail.body.data.data[0].email).toBe('list7@test.local');
  });

  it('filters by status', async () => {
    const res = await adminAgent.get('/api/users?status=INACTIVE&limit=100');
    expectStatus(res, 200);
    expect(res.body.data.data.length).toBeGreaterThanOrEqual(1);
    res.body.data.data.forEach((u) => expect(u.status).toBe('INACTIVE'));
    expect(res.body.data.data.map((u) => u.email)).toContain('sleepy@test.local');
  });

  it('filters by role', async () => {
    const res = await adminAgent.get('/api/users?role=ADMIN&limit=100');
    expectStatus(res, 200);
    res.body.data.data.forEach((u) => expect(u.role).toBe('ADMIN'));
    expect(res.body.data.data.map((u) => u.email)).toContain('list4@test.local');
  });

  it('combines filters', async () => {
    const res = await adminAgent.get('/api/users?role=USER&status=ACTIVE&search=list');
    expectStatus(res, 200);
    res.body.data.data.forEach((u) => {
      expect(u.role).toBe('USER');
      expect(u.status).toBe('ACTIVE');
    });
  });
});

describe('PATCH /api/users/:id (profile update)', () => {
  let targetId;

  beforeAll(async () => {
    const created = await adminAgent.post('/api/users').send(newUser({ name: 'Patch Me', email: 'patchme@test.local' }));
    expectStatus(created, 201);
    targetId = created.body.data.user.id;
  });

  it('updates name and email', async () => {
    const res = await adminAgent.patch(`/api/users/${targetId}`).send({ name: 'Patched Name', email: 'patched@test.local' });
    expectStatus(res, 200);
    expect(res.body.data.user.name).toBe('Patched Name');
    expect(res.body.data.user.email).toBe('patched@test.local');
  });

  it('updates role as admin', async () => {
    const res = await adminAgent.patch(`/api/users/${targetId}`).send({ role: 'ADMIN' });
    expectStatus(res, 200);
    expect(res.body.data.user.role).toBe('ADMIN');
  });

  it('returns 400 for an empty name', async () => {
    const res = await adminAgent.patch(`/api/users/${targetId}`).send({ name: '   ' });
    expectStatus(res, 400);
  });

  it('returns 400 for an invalid email', async () => {
    const res = await adminAgent.patch(`/api/users/${targetId}`).send({ email: 'nope' });
    expectStatus(res, 400);
  });

  it('returns 409 when updating to an existing email', async () => {
    const res = await adminAgent.patch(`/api/users/${targetId}`).send({ email: 'jane@test.local' });
    expectStatus(res, 409);
  });

  it('returns 404 for a missing user', async () => {
    const res = await adminAgent.patch('/api/users/999999').send({ name: 'Ghost' });
    expectStatus(res, 404);
  });
});

describe('PATCH /api/users/:id/status', () => {
  let targetId;

  beforeAll(async () => {
    const created = await adminAgent.post('/api/users').send(newUser({ email: 'status-target@test.local' }));
    expectStatus(created, 201);
    targetId = created.body.data.user.id;
  });

  it('deactivates and reactivates a user', async () => {
    const off = await adminAgent.patch(`/api/users/${targetId}/status`).send({ status: 'INACTIVE' });
    expectStatus(off, 200);
    expect(off.body.data.user.status).toBe('INACTIVE');

    const on = await adminAgent.patch(`/api/users/${targetId}/status`).send({ status: 'ACTIVE' });
    expectStatus(on, 200);
    expect(on.body.data.user.status).toBe('ACTIVE');
  });

  it('returns 400 for an invalid status value', async () => {
    const res = await adminAgent.patch(`/api/users/${targetId}/status`).send({ status: 'DELETED' });
    expectStatus(res, 400);
  });

  it('returns 404 for a missing user', async () => {
    const res = await adminAgent.patch('/api/users/999999/status').send({ status: 'INACTIVE' });
    expectStatus(res, 404);
  });
});

describe('DELETE /api/users/:id (soft delete)', () => {
  it('sets status to INACTIVE and keeps the SQLite row', async () => {
    const created = await adminAgent.post('/api/users').send(newUser({ email: 'softdelete@test.local' }));
    expectStatus(created, 201);
    const id = created.body.data.user.id;

    const res = await adminAgent.delete(`/api/users/${id}`);
    expectStatus(res, 200);
    expect(res.body.data.user.status).toBe('INACTIVE');

    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    expect(row).toBeDefined();
    expect(row.status).toBe('INACTIVE');
    expect(row.email).toBe('softdelete@test.local');

    const fetched = await adminAgent.get(`/api/users/${id}`);
    expectStatus(fetched, 200);
    expect(fetched.body.data.user.status).toBe('INACTIVE');
  });

  it('returns 404 for a missing user', async () => {
    const res = await adminAgent.delete('/api/users/999999');
    expectStatus(res, 404);
  });
});