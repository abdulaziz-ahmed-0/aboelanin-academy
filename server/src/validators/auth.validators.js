const { body } = require('express-validator');

// A password has to be more than eight characters: «12345678» passes a length
// check and falls to the first guess in any password list. Letters and digits,
// both required, and never the obvious sequences.
const WEAK = new Set([
  '12345678', '123456789', '1234567890', 'password', 'password1',
  'qwertyui', 'qwerty123', '11111111', '00000000', 'abcd1234', 'iloveyou',
]);

function passwordRule(field, message) {
  return body(field)
    .isLength({ min: 8, max: 128 })
    .withMessage(message)
    .bail()
    .matches(/[A-Za-z\u0600-\u06FF]/)
    .withMessage('كلمة السر لازم فيها حرف واحد على الأقل')
    .bail()
    .matches(/[0-9]/)
    .withMessage('كلمة السر لازم فيها رقم واحد على الأقل')
    .bail()
    .custom((value) => !WEAK.has(String(value).toLowerCase()))
    .withMessage('كلمة السر دي سهلة جدًا — اختار حاجة أصعب');
}

const registerRules = [
  body('name').trim().isLength({ min: 3, max: 80 }).withMessage('اكتب اسمك بالكامل'),
  body('email').trim().isEmail().withMessage('اكتب بريد صحيح').normalizeEmail(),
  passwordRule('password', 'كلمة السر ٨ حروف على الأقل'),
  body('phone')
    .trim()
    .notEmpty()
    .withMessage('اكتب رقم الموبايل')
    .bail()
    .matches(/^[0-9+][0-9\s-]{7,19}$/)
    .withMessage('رقم الموبايل مش صحيح، اكتبه بالأرقام زي 01012345678'),
  body('gradeSlug').trim().notEmpty().withMessage('اختار صفك الدراسي').bail().isString(),
];

const loginRules = [
  body('email').trim().isEmail().withMessage('اكتب بريد صحيح'),
  body('password').notEmpty().withMessage('اكتب كلمة السر'),
];

const changePasswordRules = [
  body('currentPassword').notEmpty().withMessage('اكتب كلمة السر الحالية'),
  passwordRule('newPassword', 'كلمة السر الجديدة ٨ حروف على الأقل'),
];

const forgotPasswordRules = [
  body('email').trim().isEmail().withMessage('اكتب بريد صحيح').normalizeEmail(),
];

const resetPasswordRules = [
  body('token').trim().isLength({ min: 32, max: 128 }).withMessage('لينك إعادة التعيين مش صحيح'),
  passwordRule('password', 'كلمة السر الجديدة ٨ حروف على الأقل'),
];

module.exports = { registerRules, loginRules, changePasswordRules, forgotPasswordRules, resetPasswordRules };
