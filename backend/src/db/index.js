'use strict';

const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dbPath = process.env.DB_PATH || './data/app.db';
const resolvedDbPath = path.resolve(dbPath);
const dbDir = path.dirname(resolvedDbPath);

if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const db = new Database(resolvedDbPath);

// Enable WAL mode for better concurrency and performance.
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

module.exports = db;
