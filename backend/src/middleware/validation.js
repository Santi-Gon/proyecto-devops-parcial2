'use strict';

const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validatePassword(password) {
  return typeof password === 'string' && PASSWORD_REGEX.test(password);
}

function validateEmail(email) {
  return typeof email === 'string' && EMAIL_REGEX.test(email);
}

function passwordErrorMessage() {
  return 'Password must be at least 8 characters long and contain at least one uppercase letter, one lowercase letter, and one number.';
}

function validateCreateUser(req, res, next) {
  const { name, email, password, role } = req.body || {};
  const errors = [];

  if (!name || typeof name !== 'string' || name.trim().length === 0) {
    errors.push('Name is required.');
  }

  if (!validateEmail(email)) {
    errors.push('A valid email is required.');
  }

  if (!validatePassword(password)) {
    errors.push(passwordErrorMessage());
  }

  if (role !== undefined && !['ADMIN', 'USER'].includes(role)) {
    errors.push('Role must be ADMIN or USER.');
  }

  if (errors.length > 0) {
    return res.status(400).json({
      statusCode: 400,
      data: null,
      error: errors.join(' '),
    });
  }

  next();
}

function validateUpdateUser(req, res, next) {
  const { name, email, role } = req.body || {};
  const errors = [];

  if (name !== undefined && (typeof name !== 'string' || name.trim().length === 0)) {
    errors.push('Name cannot be empty.');
  }

  if (email !== undefined && !validateEmail(email)) {
    errors.push('A valid email is required.');
  }

  if (role !== undefined && !['ADMIN', 'USER'].includes(role)) {
    errors.push('Role must be ADMIN or USER.');
  }

  if (errors.length > 0) {
    return res.status(400).json({
      statusCode: 400,
      data: null,
      error: errors.join(' '),
    });
  }

  next();
}

function validateStatusUpdate(req, res, next) {
  const { status } = req.body || {};
  if (!['ACTIVE', 'INACTIVE'].includes(status)) {
    return res.status(400).json({
      statusCode: 400,
      data: null,
      error: "Status must be 'ACTIVE' or 'INACTIVE'.",
    });
  }
  next();
}

function validateLogin(req, res, next) {
  const { email, password } = req.body || {};
  if (!validateEmail(email) || typeof password !== 'string' || password.length === 0) {
    return res.status(400).json({
      statusCode: 400,
      data: null,
      error: 'Email and password are required.',
    });
  }
  next();
}

module.exports = {
  validatePassword,
  validateEmail,
  passwordErrorMessage,
  validateCreateUser,
  validateUpdateUser,
  validateStatusUpdate,
  validateLogin,
};
