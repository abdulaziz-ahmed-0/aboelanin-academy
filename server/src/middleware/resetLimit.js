const rateLimit = require('express-rate-limit');

const MESSAGE = 'محاولات كتير على نفس الطلب. استنى ربع ساعة وجرّب تاني';

/**
 * Two buckets guard the reset endpoints: one per IP and one per email address.
 * Per-IP stops one machine spraying many addresses; per-email stops a single
 * address being hammered from many machines.
 */
function createResetLimiters({
  windowMs = 15 * 60 * 1000,
  maxPerIp = Number(process.env.RESET_MAX_PER_IP || 3),
  maxPerEmail = Number(process.env.RESET_MAX_PER_EMAIL || 3),
  ipMaxForReset = Number(process.env.RESET_MAX_PER_IP_RESET || 10),
} = {}) {
  const base = {
    windowMs,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: { message: MESSAGE } },
  };

  const ipLimiter = rateLimit({ ...base, max: maxPerIp });

  const emailLimiter = rateLimit({
    ...base,
    max: maxPerEmail,
    keyGenerator: (req) => {
      const email = req.body && req.body.email ? String(req.body.email).trim().toLowerCase() : '';
      // no email in the body: fall back to the address, so the bucket still exists
      return email || `ip:${req.ip}`;
    },
  });

  // the reset endpoint carries a token instead of an email, so it only needs the address
  const resetIpLimiter = rateLimit({ ...base, max: ipMaxForReset });

  return { ipLimiter, emailLimiter, resetIpLimiter };
}

module.exports = { createResetLimiters, MESSAGE };
