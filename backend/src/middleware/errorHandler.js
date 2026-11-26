'use strict';

function errorHandler(err, req, res, _next) {
  const statusCode = err.statusCode || err.status || 500;
  const message = err.message || 'Internal server error';

  // Structured error log with required fields.
  const logEntry = {
    rt_ms: 0,
    endpoint: req.route ? req.baseUrl + req.route.path : req.path,
    type: 'error',
    statusCode,
    timestamp: new Date().toISOString(),
    method: req.method,
    error: message,
    stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
  };

  // eslint-disable-next-line no-console
  console.error(JSON.stringify(logEntry));

  res.status(statusCode).json({
    statusCode,
    data: null,
    error: message,
  });
}

module.exports = { errorHandler };
