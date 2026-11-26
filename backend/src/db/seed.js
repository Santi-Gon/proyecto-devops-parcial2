'use strict';

const bcrypt = require('bcryptjs');
const db = require('./index');

const SALT_ROUNDS = 12;

function seedAdmin() {
  const adminEmail = process.env.ADMIN_EMAIL || 'admin@uteq.edu.mx';
  const adminPassword = process.env.ADMIN_PASSWORD || 'Admin1234';
  const adminName = process.env.ADMIN_NAME || 'Administrator';

  const existing = db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(adminEmail);
  if (existing) {
    return;
  }

  const now = new Date().toISOString();
  const hash = bcrypt.hashSync(adminPassword, SALT_ROUNDS);

  db.prepare(`
    INSERT INTO users (name, email, role, status, passwordHash, createdAt, updatedAt)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(adminName, adminEmail.toLowerCase(), 'ADMIN', 'ACTIVE', hash, now, now);
}

module.exports = { seedAdmin };
