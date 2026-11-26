'use strict';

const { getOtelLogger } = require('../observability/otel');

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordHash',
  'token',
  'accessToken',
  'refreshToken',
  'authorization',
  'cookie',
  'session',
  'sessionid',
  'connect.sid',
]);

function sanitizeHeaders(headers) {
  if (!headers || typeof headers !== 'object') return {};
  const result = {};
  Object.keys(headers).forEach((key) => {
    const lower = key.toLowerCase();
    if (SENSITIVE_KEYS.has(lower)) {
      result[key] = '[REDACTED]';
    } else {
      result[key] = headers[key];
    }
  });
  return result;
}

function sanitizeBody(body) {
  if (!body || typeof body !== 'object') return body;
  const result = {};
  Object.keys(body).forEach((key) => {
    const lower = key.toLowerCase();
    if (SENSITIVE_KEYS.has(lower)) {
      result[key] = '[REDACTED]';
    } else {
      result[key] = body[key];
    }
  });
  return result;
}

function normalizeRoute(req) {
  if (req.route && req.route.path) {
    return req.baseUrl + req.route.path;
  }
  return req.path || req.url;
}

function requestLogger(req, res, next) {
  const start = process.hrtime.bigint();
  const otelLogger = getOtelLogger();

  function logRequest() {
    const durationNs = process.hrtime.bigint() - start;
    const rtMs = Number(durationNs) / 1_000_000;
    const endpoint = normalizeRoute(req);
    const statusCode = res.statusCode || 0;
    const timestamp = new Date().toISOString();

    const logEntry = {
      rt_ms: Math.round(rtMs * 100) / 100,
      endpoint,
      type: statusCode >= 500 ? 'error' : 'http_request',
      statusCode,
      timestamp,
      method: req.method,
      path: req.path,
      query: req.query,
      user_id: req.session && req.session.userId ? req.session.userId : null,
      user_agent: req.get('user-agent'),
      request_headers: sanitizeHeaders(req.headers),
      request_body: sanitizeBody(req.body),
    };

    // Structured stdout log for OpenObserve/container collection.
    // eslint-disable-next-line no-console
    console.log(JSON.stringify(logEntry));

    // OTLP log export to OpenObserve.
    try {
      otelLogger.emit({
        severityNumber: statusCode >= 500 ? 17 : statusCode >= 400 ? 13 : 9,
        severityText: statusCode >= 500 ? 'ERROR' : statusCode >= 400 ? 'WARN' : 'INFO',
        body: JSON.stringify(logEntry),
        attributes: {
          'http.route': endpoint,
          'http.method': req.method,
          'http.status_code': statusCode,
        },
      });
    } catch (err) {
      // Ignore OTEL logging errors to prevent request failure.
    }
  }

  res.on('finish', logRequest);
  res.on('close', logRequest);

  next();
}

module.exports = { requestLogger, sanitizeBody };
