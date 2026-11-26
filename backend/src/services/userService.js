'use strict';

const bcrypt = require('bcryptjs');
const db = require('../db');

const SALT_ROUNDS = 12;
const PUBLIC_FIELDS = [
  'id',
  'name',
  'email',
  'role',
  'status',
  'createdAt',
  'updatedAt',
];

function toPublicUser(row) {
  if (!row) return null;
  const result = {};
  PUBLIC_FIELDS.forEach((field) => {
    result[field] = row[field];
  });
  return result;
}

function findByEmail(email) {
  return db.prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)').get(email);
}

function findById(id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

function list({ page = 1, limit = 10, status, role, search } = {}) {
  const offset = Math.max(0, (parseInt(page, 10) - 1) * parseInt(limit, 10));
  const pageSize = Math.min(Math.max(1, parseInt(limit, 10)), 100);

  const conditions = [];
  const params = [];

  if (status) {
    conditions.push('status = ?');
    params.push(status);
  }
  if (role) {
    conditions.push('role = ?');
    params.push(role);
  }
  if (search) {
    conditions.push('(LOWER(name) LIKE ? OR LOWER(email) LIKE ?)');
    params.push(`%${search.toLowerCase()}%`, `%${search.toLowerCase()}%`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countStmt = db.prepare(`SELECT COUNT(*) as total FROM users ${whereClause}`);
  const { total } = countStmt.get(...params);

  const rowsStmt = db.prepare(
    `SELECT ${PUBLIC_FIELDS.join(', ')} FROM users ${whereClause} ORDER BY createdAt DESC LIMIT ? OFFSET ?`
  );
  const rows = rowsStmt.all(...params, pageSize, offset);

  return {
    data: rows,
    meta: {
      total,
      page: parseInt(page, 10),
      limit: pageSize,
      totalPages: Math.ceil(total / pageSize),
    },
  };
}

function create({ name, email, password, role = 'USER' }) {
  const existing = findByEmail(email);
  if (existing) {
    const error = new Error('A user with this email already exists.');
    error.statusCode = 409;
    throw error;
  }

  const now = new Date().toISOString();
  const hash = bcrypt.hashSync(password, SALT_ROUNDS);

  const result = db.prepare(`
    INSERT INTO users (name, email, role, status, passwordHash, createdAt, updatedAt)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(name.trim(), email.toLowerCase().trim(), role, 'ACTIVE', hash, now, now);

  return toPublicUser(findById(result.lastInsertRowid));
}

function update(id, { name, email, role }) {
  const user = findById(id);
  if (!user) {
    const error = new Error('User not found.');
    error.statusCode = 404;
    throw error;
  }

  if (email && email.toLowerCase().trim() !== user.email.toLowerCase()) {
    const existing = findByEmail(email);
    if (existing && existing.id !== id) {
      const error = new Error('A user with this email already exists.');
      error.statusCode = 409;
      throw error;
    }
  }

  const updates = [];
  const params = [];

  if (name !== undefined) {
    updates.push('name = ?');
    params.push(name.trim());
  }
  if (email !== undefined) {
    updates.push('email = ?');
    params.push(email.toLowerCase().trim());
  }
  if (role !== undefined) {
    updates.push('role = ?');
    params.push(role);
  }

  if (updates.length === 0) {
    return toPublicUser(user);
  }

  updates.push('updatedAt = ?');
  params.push(new Date().toISOString());
  params.push(id);

  db.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).run(...params);
  return toPublicUser(findById(id));
}

function updateStatus(id, status) {
  const user = findById(id);
  if (!user) {
    const error = new Error('User not found.');
    error.statusCode = 404;
    throw error;
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE users SET status = ?, updatedAt = ? WHERE id = ?').run(status, now, id);
  return toPublicUser(findById(id));
}

function softDelete(id) {
  return updateStatus(id, 'INACTIVE');
}

function verifyPassword(user, password) {
  return bcrypt.compareSync(password, user.passwordHash);
}

module.exports = {
  findByEmail,
  findById,
  list,
  create,
  update,
  updateStatus,
  softDelete,
  verifyPassword,
  toPublicUser,
};
