'use strict';

const express = require('express');
const userService = require('../services/userService');
const { requireAuth, requireRole, allowSelfOrAdmin } = require('../middleware/auth');
const {
  validateCreateUser,
  validateUpdateUser,
  validateStatusUpdate,
} = require('../middleware/validation');

const router = express.Router();

router.get('/', requireAuth, requireRole('ADMIN'), (req, res, next) => {
  try {
    const { page, limit, status, role, search } = req.query;
    const result = userService.list({ page, limit, status, role, search });
    res.status(200).json({
      statusCode: 200,
      data: result,
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, requireRole('ADMIN'), validateCreateUser, (req, res, next) => {
  try {
    const user = userService.create(req.body);
    res.status(201).json({
      statusCode: 201,
      data: { user },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', requireAuth, allowSelfOrAdmin, (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const user = userService.findById(id);
    if (!user) {
      return res.status(404).json({
        statusCode: 404,
        data: null,
        error: 'User not found.',
      });
    }
    res.status(200).json({
      statusCode: 200,
      data: { user: userService.toPublicUser(user) },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requireAuth, allowSelfOrAdmin, validateUpdateUser, (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);

    // Non-admin users cannot change their own role.
    if (req.session.role !== 'ADMIN' && req.body.role !== undefined) {
      return res.status(403).json({
        statusCode: 403,
        data: null,
        error: 'Forbidden. You cannot change your role.',
      });
    }

    const user = userService.update(id, req.body);
    res.status(200).json({
      statusCode: 200,
      data: { user },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/status', requireAuth, requireRole('ADMIN'), validateStatusUpdate, (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const user = userService.updateStatus(id, req.body.status);
    res.status(200).json({
      statusCode: 200,
      data: { user },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, requireRole('ADMIN'), (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const user = userService.softDelete(id);
    res.status(200).json({
      statusCode: 200,
      data: { user },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
