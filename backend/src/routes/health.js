'use strict';

const express = require('express');
const db = require('../db');

const router = express.Router();

router.get('/', (req, res) => {
  let dbHealthy = false;
  try {
    db.prepare('SELECT 1').get();
    dbHealthy = true;
  } catch (_err) {
    dbHealthy = false;
  }

  const statusCode = dbHealthy ? 200 : 503;
  res.status(statusCode).json({
    statusCode,
    data: {
      healthy: dbHealthy,
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    },
    error: dbHealthy ? null : 'Database is not available.',
  });
});

module.exports = router;
