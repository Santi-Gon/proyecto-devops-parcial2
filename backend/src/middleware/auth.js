'use strict';

function requireAuth(req, res, next) {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({
      statusCode: 401,
      data: null,
      error: 'Unauthorized. Please log in.',
    });
  }
  next();
}

function requireRole(roles) {
  const allowed = new Set(Array.isArray(roles) ? roles : [roles]);
  return (req, res, next) => {
    if (!req.session || !req.session.userId) {
      return res.status(401).json({
        statusCode: 401,
        data: null,
        error: 'Unauthorized. Please log in.',
      });
    }
    if (!allowed.has(req.session.role)) {
      return res.status(403).json({
        statusCode: 403,
        data: null,
        error: 'Forbidden. Insufficient permissions.',
      });
    }
    next();
  };
}

function allowSelfOrAdmin(req, res, next) {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({
      statusCode: 401,
      data: null,
      error: 'Unauthorized. Please log in.',
    });
  }
  const targetId = parseInt(req.params.id, 10);
  if (req.session.role === 'ADMIN' || req.session.userId === targetId) {
    return next();
  }
  return res.status(403).json({
    statusCode: 403,
    data: null,
    error: 'Forbidden. You can only access your own profile.',
  });
}

module.exports = {
  requireAuth,
  requireRole,
  allowSelfOrAdmin,
};
