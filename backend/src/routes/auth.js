'use strict';

const express = require('express');
const rateLimit = require('express-rate-limit');
const userService = require('../services/userService');
const { requireAuth } = require('../middleware/auth');
const { validateLogin } = require('../middleware/validation');

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      statusCode: 429,
      data: null,
      error: 'Too many login attempts. Please try again later.',
    });
  },
});

router.post('/login', loginLimiter, validateLogin, (req, res) => {
  const { email, password } = req.body;
  const user = userService.findByEmail(email);

  if (!user || user.status === 'INACTIVE' || !userService.verifyPassword(user, password)) {
    return res.status(401).json({
      statusCode: 401,
      data: null,
      error: 'Invalid email or password.',
    });
  }

  req.session.regenerate((err) => {
    if (err) {
      return res.status(500).json({
        statusCode: 500,
        data: null,
        error: 'Could not create session.',
      });
    }

    req.session.userId = user.id;
    req.session.role = user.role;
    req.session.email = user.email;

    req.session.save((saveErr) => {
      if (saveErr) {
        return res.status(500).json({
          statusCode: 500,
          data: null,
          error: 'Could not save session.',
        });
      }

      res.status(200).json({
        statusCode: 200,
        data: { user: userService.toPublicUser(user) },
        error: null,
      });
    });
  });
});

router.post('/logout', requireAuth, (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({
        statusCode: 500,
        data: null,
        error: 'Could not log out.',
      });
    }
    res.clearCookie('connect.sid');
    res.status(200).json({
      statusCode: 200,
      data: { message: 'Logged out successfully.' },
      error: null,
    });
  });
});

router.get('/me', requireAuth, (req, res) => {
  const user = userService.findById(req.session.userId);
  if (!user) {
    return res.status(401).json({
      statusCode: 401,
      data: null,
      error: 'Session user not found.',
    });
  }
  res.status(200).json({
    statusCode: 200,
    data: { user: userService.toPublicUser(user) },
    error: null,
  });
});

module.exports = router;
