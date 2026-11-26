'use strict';

// Production entrypoint that also serves the built frontend (frontend/dist)
// as static assets from the Express backend, so a single container exposes
// both the API and the SPA. The existing app.js (API routes) is left untouched;
// this file mounts a thin static + SPA-fallback layer in front of it.

require('dotenv').config();

const express = require('express');
const path = require('path');
const fs = require('fs');

const { initObservability, shutdownObservability } = require('./observability/otel');
const { initSchema } = require('./db/schema');
const { seedAdmin } = require('./db/seed');
const app = require('./app');

initObservability();
initSchema();
seedAdmin();

const PORT = process.env.PORT || 3001;
const FRONTEND_DIST = path.resolve(__dirname, '../../frontend/dist');
const hasStatic = fs.existsSync(FRONTEND_DIST);

const server = express();

if (hasStatic) {
  // 1) Serve built assets (JS/CSS/images).
  server.use(express.static(FRONTEND_DIST));

  // 2) SPA fallback: any non-API GET should receive index.html so that
  //    client-side routes (/login, /users, ...) resolve correctly.
  server.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api') && !req.path.startsWith('/health')) {
      return res.sendFile(path.join(FRONTEND_DIST, 'index.html'));
    }
    return next();
  });
}

// 3) Existing Express app handles /health and /api/* plus its 404 handler.
server.use(app);

const httpServer = server.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(JSON.stringify({
    type: 'startup',
    timestamp: new Date().toISOString(),
    message: `Server listening on port ${PORT} (static=${hasStatic})`,
  }));
});

function gracefulShutdown(signal) {
  // eslint-disable-next-line no-console
  console.log(JSON.stringify({
    type: 'shutdown',
    timestamp: new Date().toISOString(),
    message: `Received ${signal}. Shutting down gracefully.`,
  }));
  httpServer.close(async () => {
    await shutdownObservability();
    process.exit(0);
  });
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
