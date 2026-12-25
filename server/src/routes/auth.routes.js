const express = require('express');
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

const { ipLimiter, emailLimiter, resetIpLimiter } = createResetLimiters();

const router = express.Router();

router.post('/register', registerRules, validate, controller.register);
router.post('/login', loginRules, validate, controller.login);
router.get('/me', requireAuth, controller.me);
router.patch('/me', requireAuth, controller.updateMe);
router.patch('/password', requireAuth, changePasswordRules, validate, controller.changePassword);
// a forgotten password: same answer whether or not the account exists
router.post('/forgot-password', ipLimiter, emailLimiter, forgotPasswordRules, validate, controller.forgotPassword);
router.post('/reset-password', resetIpLimiter, resetPasswordRules, validate, controller.resetPassword);
router.get('/reset-password/check', controller.checkResetToken);

module.exports = router;
