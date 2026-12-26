const jwt = require('jsonwebtoken');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const User = require('../models/User');

function readToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  return null;
}

async function loadUser(req) {
  const token = readToken(req);
  if (!token) return null;
  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch (err) {
    throw ApiError.unauthorized('انتهت الجلسة، سجّل دخول تاني');
  }
  const user = await User.findById(payload.sub);
  if (!user) throw ApiError.unauthorized('الحساب ده مش موجود');
  // A password change ends every session signed before it. The token carries the
  // moment the password last changed (pv, in ms); a token without the current
  // value was signed before the change.
  if (user.passwordChangedAt) {
    const changedAt = new Date(user.passwordChangedAt).getTime();
    const stamped = typeof payload.pv === 'number' ? payload.pv : 0;
    if (stamped !== changedAt) throw ApiError.unauthorized('كلمة السر اتغيرت، سجّل دخول تاني');
  }
  return user;
}

// while a temporary password is in place, only these two calls are allowed
const ALLOWED_WITH_TEMP_PASSWORD = new Set(['/api/auth/me', '/api/auth/password']);

function isPasswordChangeAllowed(req) {
  const path = String(req.originalUrl || '').split('?')[0].replace(/\/+$/, '');
  return ALLOWED_WITH_TEMP_PASSWORD.has(path);
}

async function requireAuth(req, res, next) {
  try {
    const user = await loadUser(req);
    if (!user) throw ApiError.unauthorized();
    if (user.mustChangePassword && !isPasswordChangeAllowed(req)) {
      throw ApiError.forbidden('لازم تغيّر كلمة السر المؤقتة الأول قبل ما تستخدم المنصة');
    }
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

async function optionalAuth(req, res, next) {
  try {
    req.user = await loadUser(req);
    next();
  } catch (err) {
    if (err.status === 401) return next();
    next(err);
  }
}

// optionalAuth leaves the temp-password lock out, so the guest-friendly routers
// put it back for anyone who is signed in
function blockTempPassword(req, res, next) {
  if (req.user && req.user.mustChangePassword) {
    return next(ApiError.forbidden('لازم تغيّر كلمة السر المؤقتة الأول قبل ما تستخدم المنصة'));
  }
  return next();
}

function requireRole(...roles) {
  return function guard(req, res, next) {
    if (!req.user) return next(ApiError.unauthorized());
    if (!roles.includes(req.user.role)) return next(ApiError.forbidden('الصفحة دي للمستر بس'));
    return next();
  };
}

function signToken(user) {
  const payload = {
    sub: String(user._id),
    role: user.role,
    // the password's version, so a change can retire every older token
    pv: user.passwordChangedAt ? new Date(user.passwordChangedAt).getTime() : 0,
  };
  return jwt.sign(payload, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
}

module.exports = { requireAuth, optionalAuth, requireRole, blockTempPassword, signToken };
