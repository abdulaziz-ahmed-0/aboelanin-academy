const crypto = require('crypto');
const env = require('../config/env');
const User = require('../models/User');
const PasswordReset = require('../models/PasswordReset');
const mailer = require('./mailer.service');

const TOKEN_TTL_MINUTES = env.resetTokenTtlMinutes;

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function resetLink(token) {
  return `${env.appUrl}/reset-password?token=${token}`;
}

/**
 * Creates a single-use reset token for the account, if it exists.
 * Always resolves; the caller answers the same way either way so the endpoint
 * can't be used to find out which emails have accounts.
 */
async function requestReset(email) {
  const user = await User.findOne({ email: String(email).toLowerCase() });
  if (!user || !user.isActive) {
    // nothing is sent to an address with no account: a bounce damages the sending
    // account's reputation, and the caller answers the same way regardless
    console.warn('[auth] password reset asked for an address with no account — no email sent');
    return { sent: false, reason: 'no-account' };
  }

  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MINUTES * 60 * 1000);

  // one live link per account: an older request stops working when a new one is made
  await PasswordReset.deleteMany({ user: user._id, usedAt: null });
  await PasswordReset.create({ user: user._id, tokenHash: hashToken(token), expiresAt });

  const mail = mailer.resetEmail({
    name: user.name,
    link: resetLink(token),
    minutes: TOKEN_TTL_MINUTES,
  });
  const result = await mailer.send({ to: user.email, ...mail });

  if (!result.ok) return { sent: false, reason: result.reason, user };
  return { sent: true, user };
}

/**
 * Checks a token without using it up, so the reset page can say "this link is
 * dead" before asking for a new password.
 */
async function inspectToken(token) {
  if (!token || typeof token !== 'string') return { valid: false, reason: 'missing' };
  const row = await PasswordReset.findOne({ tokenHash: hashToken(token) });
  if (!row) return { valid: false, reason: 'unknown' };
  if (row.usedAt) return { valid: false, reason: 'used' };
  if (row.expiresAt.getTime() <= Date.now()) return { valid: false, reason: 'expired' };
  const user = await User.findById(row.user);
  if (!user || !user.isActive) return { valid: false, reason: 'unknown' };
  // a password changed by any other route (account page, teacher's temporary
  // password) cancels the links that were sent before it
  if (user.passwordChangedAt && row.createdAt.getTime() < new Date(user.passwordChangedAt).getTime()) {
    return { valid: false, reason: 'revoked' };
  }
  return { valid: true, row, user };
}

/** Kills every pending link for an account (used when the password changes). */
async function revokeAll(userId) {
  if (!userId) return;
  await PasswordReset.deleteMany({ user: userId, usedAt: null });
}

/** Consumes the token and sets the new password. */
async function consumeReset(token, newPassword) {
  const check = await inspectToken(token);
  if (!check.valid) return check;

  const { row, user } = check;
  await user.setPassword(newPassword);
  user.passwordChangedAt = new Date();
  user.failedLogins = 0;
  user.lockUntil = null;
  await user.save();

  row.usedAt = new Date();
  await row.save();
  // any other pending link for this account dies with the password change
  await revokeAll(user._id);

  return { valid: true, user };
}

module.exports = { TOKEN_TTL_MINUTES, hashToken, resetLink, requestReset, inspectToken, consumeReset, revokeAll };
