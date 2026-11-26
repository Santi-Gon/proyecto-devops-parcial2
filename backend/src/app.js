'use strict';

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const session = require('express-session');
const SQLiteStore = require('connect-sqlite3')(session);
const path = require('path');

const { requestLogger } = require('./middleware/logger');
const { errorHandler } = require('./middleware/errorHandler');
const authRoutes = require('./routes/auth');
const usersRoutes = require('./routes/users');
const healthRoutes = require('./routes/health');

const app = express();
const isDev = process.env.NODE_ENV === 'development';

// Session cookie `secure` flag. Defaults to false so plain-HTTP access on EC2
// (http://<host>:<port>) preserves the connect.sid cookie. Set COOKIE_SECURE=true
// only when serving HTTPS (directly or behind a TLS proxy that sets secure cookies).
const cookieSecure = process.env.COOKIE_SECURE === 'true';

app.use(helmet());
const corsOrigin = process.env.FRONTEND_URL
  ? process.env.FRONTEND_URL.split(',')
  : (isDev ? ['http://localhost:5173', 'http://localhost:3000'] : false);
app.use(cors({
  origin: corsOrigin,
  credentials: true,
}));
app.use(express.json());

// Session store persisted alongside the application database.
const sessionDbDir = path.dirname(require('./db').name || './data/app.db');
app.use(session({
  store: new SQLiteStore({
    dir: sessionDbDir,
    db: 'sessions.db',
  }),
  secret: process.env.SESSION_SECRET || 'change_this_secret_in_production',
  resave: false,
  saveUninitialized: false,
  name: 'connect.sid',
  cookie: {
    secure: cookieSecure,
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 24 * 60 * 60 * 1000,
  },
}));

app.use(requestLogger);

app.use('/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/users', usersRoutes);

app.use((_req, res) => {
  res.status(404).json({
    statusCode: 404,
    data: null,
    error: 'Resource not found.',
  });
});

app.use(errorHandler);

module.exports = app;
