const { body } = require('express-validator');

const registerRules = [
  body('name').trim().isLength({ min: 3, max: 80 }).withMessage('اكتب اسمك بالكامل'),
  body('email').trim().isEmail().withMessage('اكتب بريد صحيح').normalizeEmail(),
  body('password').isLength({ min: 8 }).withMessage('كلمة السر ٨ حروف على الأقل'),
  body('phone')
    .trim()
    .notEmpty()
    .withMessage('اكتب رقم الموبايل')
    .bail()
    .matches(/^[0-9+][0-9\s-]{7,19}$/)
    .withMessage('رقم الموبايل مش صحيح، اكتبه بالأرقام زي 01012345678'),
  body('gradeSlug').optional({ values: 'falsy' }).isString(),
];

const loginRules = [
  body('email').trim().isEmail().withMessage('اكتب بريد صحيح'),
  body('password').notEmpty().withMessage('اكتب كلمة السر'),
];

const changePasswordRules = [
  body('currentPassword').notEmpty().withMessage('اكتب كلمة السر الحالية'),
  body('newPassword').isLength({ min: 8 }).withMessage('كلمة السر الجديدة ٨ حروف على الأقل'),
];

const forgotPasswordRules = [
  body('email').trim().isEmail().withMessage('اكتب بريد صحيح').normalizeEmail(),
];

const resetPasswordRules = [
  body('token').trim().isLength({ min: 32, max: 128 }).withMessage('لينك إعادة التعيين مش صحيح'),
  body('password').isLength({ min: 8 }).withMessage('كلمة السر الجديدة ٨ حروف على الأقل'),
];

module.exports = { registerRules, loginRules, changePasswordRules, forgotPasswordRules, resetPasswordRules };
