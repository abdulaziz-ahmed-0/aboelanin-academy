const express = require('express');
const rateLimit = require('express-rate-limit');
const controller = require('../controllers/auth.controller');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const {
  registerRules,
  loginRules,
  changePasswordRules,
  forgotPasswordRules,
  resetPasswordRules,
} = require('../validators/auth.validators');
const { createResetLimiters } = require('../middleware/resetLimit');
const env = require('../config/env');

const { ipLimiter, emailLimiter, resetIpLimiter } = createResetLimiters();

// Guessing passwords and creating accounts are the two cheapest attacks on a login
// page, so they get their own tight ceiling on top of the account lockout.
const skipInTests = () => env.nodeEnv === 'test';
// only the failed tries count: a whole classroom behind one school IP can sign in
// normally, but a machine guessing passwords from that IP hits the ceiling fast
const loginLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true,
  skip: skipInTests,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { message: 'محاولات دخول غلط كتير من الشبكة دي. استنى ١٠ دقايق وجرّب تاني' } },
});
const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  skip: skipInTests,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { message: 'حسابات كتير اتفتحت من الشبكة دي في وقت قصير. جرّب بعد ساعة' } },
});

const router = express.Router();

router.post('/register', registerLimiter, registerRules, validate, controller.register);
router.post('/login', loginLimiter, loginRules, validate, controller.login);
router.get('/me', requireAuth, controller.me);
router.patch('/me', requireAuth, controller.updateMe);
router.patch('/password', requireAuth, changePasswordRules, validate, controller.changePassword);
// a forgotten password: same answer whether or not the account exists
router.post('/forgot-password', ipLimiter, emailLimiter, forgotPasswordRules, validate, controller.forgotPassword);
router.post('/reset-password', resetIpLimiter, resetPasswordRules, validate, controller.resetPassword);
router.get('/reset-password/check', controller.checkResetToken);

module.exports = router;
