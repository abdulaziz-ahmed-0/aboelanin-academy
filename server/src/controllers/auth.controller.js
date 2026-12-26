const User = require('../models/User');
const Grade = require('../models/Grade');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { signToken } = require('../middleware/auth');
const mailer = require('../services/mailer.service');
const passwordReset = require('../services/passwordReset.service');

const register = asyncHandler(async (req, res) => {
  const { name, email, password, phone, gradeSlug, school } = req.body;
  const existing = await User.findOne({ email: String(email).toLowerCase() });
  if (existing) throw ApiError.conflict('فيه حساب بالبريد ده بالفعل');

  // a student without a grade would see every grade's content, so the grade is
  // required here as well as in the form
  const grade = await Grade.findOne({ slug: String(gradeSlug || '').trim() });
  if (!grade) throw ApiError.badRequest('اختار صفك الدراسي — الصف ده مش موجود');

  const user = new User({ name, email, phone, school, grade: grade._id });
  await user.setPassword(password);
  user.passwordChangedAt = new Date();
  await user.save();

  res.status(201).json({ token: signToken(user), user: user.toPublic() });
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email: String(email).toLowerCase() }).select('+passwordHash +failedLogins +lockUntil');
  if (!user || !user.isActive) throw ApiError.unauthorized('البريد أو كلمة السر مش صح');

  // a locked account stays locked even if the password is right this time
  if (user.lockUntil && user.lockUntil > new Date()) {
    const minutes = Math.max(1, Math.ceil((user.lockUntil - Date.now()) / 60000));
    throw ApiError.tooMany(`محاولات دخول كتير على الحساب ده. جرّب تاني بعد ${minutes} دقيقة`);
  }

  const ok = await user.checkPassword(password);
  if (!ok) {
    user.failedLogins = (user.failedLogins || 0) + 1;
    if (user.failedLogins >= 8) {
      user.lockUntil = new Date(Date.now() + 15 * 60 * 1000);
      user.failedLogins = 0;
    }
    await user.save();
    throw ApiError.unauthorized('البريد أو كلمة السر مش صح');
  }

  user.lastSeenAt = new Date();
  user.failedLogins = 0;
  user.lockUntil = null;
  await user.save();

  res.json({ token: signToken(user), user: user.toPublic() });
});

const me = asyncHandler(async (req, res) => {
  const grade = req.user.grade ? await Grade.findById(req.user.grade) : null;
  res.json({ user: { ...req.user.toPublic(), gradeInfo: grade ? { slug: grade.slug, title: grade.title } : null } });
});

const updateMe = asyncHandler(async (req, res) => {
  const { name, phone, school, gradeSlug, avatarColor } = req.body;
  if (name) req.user.name = name;
  if (phone !== undefined) req.user.phone = phone;
  if (school !== undefined) req.user.school = school;
  if (avatarColor) req.user.avatarColor = avatarColor;
  if (gradeSlug) {
    const grade = await Grade.findOne({ slug: gradeSlug });
    if (!grade) throw ApiError.badRequest('الصف الدراسي مش صحيح');
    req.user.grade = grade._id;
  }
  await req.user.save();
  res.json({ user: req.user.toPublic() });
});

const changePassword = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+passwordHash');
  const ok = await user.checkPassword(req.body.currentPassword);
  if (!ok) throw ApiError.badRequest('كلمة السر الحالية مش صح');
  await user.setPassword(req.body.newPassword);
  user.passwordChangedAt = new Date();
  user.mustChangePassword = false;
  user.failedLogins = 0;
  user.lockUntil = null;
  await user.save();
  await passwordReset.revokeAll(user._id);
  // the session that made the change keeps working: sign it a fresh token
  res.json({ ok: true, token: signToken(user), user: user.toPublic() });
});

// The same reply every time, so this endpoint can't be used to find out which
// emails have accounts.
const forgotReply = () => ({
  ok: true,
  message: `لو فيه حساب بالبريد ده، بعتنالك لينك لإعادة تعيين كلمة السر. اللينك شغال ${env.resetTokenTtlMinutes} دقيقة.`,
});

const forgotPassword = asyncHandler(async (req, res) => {
  // checked before the account lookup, so the answer says nothing about the account
  if (!mailer.isConfigured()) {
    throw new ApiError(503, 'إرسال الإيميل مش متظبط على السيرفر. كلّم المستر يظبط إعدادات البريد.');
  }

  const result = await passwordReset.requestReset(req.body.email);
  if (!result.sent && result.reason !== 'no-account') {
    // a mail outage must not become an oracle: log it, answer like any other request
    console.error(`[auth] password reset mail was not sent (${result.reason})`);
  }
  res.json(forgotReply());
});

const RESET_REASONS = {
  missing: 'لينك إعادة التعيين مش صحيح. اطلب لينك جديد من صفحة «نسيت كلمة السر».',
  unknown: 'لينك إعادة التعيين مش صحيح. اطلب لينك جديد من صفحة «نسيت كلمة السر».',
  used: 'اللينك ده استخدم قبل كده. اطلب لينك جديد من صفحة «نسيت كلمة السر».',
  expired: `اللينك ده انتهت مدته (${env.resetTokenTtlMinutes} دقيقة). اطلب لينك جديد من صفحة «نسيت كلمة السر».`,
  revoked: 'اللينك ده اتلغى لأن كلمة السر اتغيرت. اطلب لينك جديد لو محتاجه.',
};

const checkResetToken = asyncHandler(async (req, res) => {
  const check = await passwordReset.inspectToken(req.query.token);
  res.json({
    valid: check.valid,
    reason: check.valid ? null : check.reason,
    message: check.valid ? null : RESET_REASONS[check.reason] || RESET_REASONS.unknown,
  });
});

const resetPassword = asyncHandler(async (req, res) => {
  const result = await passwordReset.consumeReset(req.body.token, req.body.password);
  if (!result.valid) {
    const message = RESET_REASONS[result.reason] || RESET_REASONS.unknown;
    throw ApiError.badRequest(message, [{ field: 'token', message }]);
  }
  res.json({ ok: true, message: 'كلمة السر اتغيرت. سجّل دخول بكلمة السر الجديدة.' });
});

module.exports = {
  register,
  login,
  me,
  updateMe,
  changePassword,
  forgotPassword,
  checkResetToken,
  resetPassword,
};
