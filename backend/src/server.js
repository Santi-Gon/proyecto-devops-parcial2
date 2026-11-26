'use strict';

require('dotenv').config();

const { initObservability, shutdownObservability } = require('./observability/otel');
const { initSchema } = require('./db/schema');
const { seedAdmin } = require('./db/seed');
const app = require('./app');

// Initialize OpenTelemetry before any other imports that should be instrumented.
initObservability();

// Initialize database schema and seed admin user.
initSchema();
seedAdmin();

const PORT = process.env.PORT || 3001;

const server = app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(JSON.stringify({
    type: 'startup',
    timestamp: new Date().toISOString(),
    message: `Server listening on port ${PORT}`,
  }));
});

async function gracefulShutdown(signal) {
  // eslint-disable-next-line no-console
  console.log(JSON.stringify({
    type: 'shutdown',
    timestamp: new Date().toISOString(),
    message: `Received ${signal}. Shutting down gracefully.`,
  }));
  server.close(async () => {
    await shutdownObservability();
    process.exit(0);
  });
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
