const crypto = require('crypto');
require('dotenv').config();

// Values that have been published in the repo, the docs or an example file. A token
// signed with one of these is a token anyone can mint, so they never sign a real session.
const PUBLIC_SECRETS = new Set([
  'aboelanin-local-dev-secret-91c3',
  'aboelanin-dev-secret-change-me',
  'replace-this-with-a-long-random-string',
  'test-secret',
  'secret',
  'changeme',
]);

const nodeEnv = process.env.NODE_ENV || 'development';

// Vercel sets VERCEL on every run, including `vercel dev` on a laptop; VERCEL_ENV says
// which one it is: production, preview, or development for that local run.
const onVercel = Boolean(process.env.VERCEL);
const onVercelDeployment = onVercel && process.env.VERCEL_ENV !== 'development';

// A hosted deployment that forgets NODE_ENV=production would run with the development
// defaults: a temporary signing key, a looser rate-limit key, quieter logs. These
// variables are set by the platform itself, so their presence is a reliable sign that
// this is a real deployment.
const HOSTING_PLATFORM =
  process.env.RENDER || process.env.FLY_APP_NAME || process.env.RAILWAY_ENVIRONMENT || onVercelDeployment;
if (HOSTING_PLATFORM && nodeEnv !== 'production') {
  throw new Error(
    `NODE_ENV is "${nodeEnv}" but this process is running on a hosting platform. ` +
      'Set NODE_ENV=production so the production guards (JWT_SECRET, error messages) apply.'
  );
}

function resolveJwtSecret() {
  const configured = (process.env.JWT_SECRET || '').trim();

  if (nodeEnv === 'production') {
    if (!configured || configured.length < 32 || PUBLIC_SECRETS.has(configured)) {
      throw new Error(
        'JWT_SECRET must be set to a random string of at least 32 characters in production. ' +
          'Generate one with: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"'
      );
    }
    return configured;
  }

  if (configured.length >= 32 && !PUBLIC_SECRETS.has(configured)) return configured;

  // Development and tests: a fresh secret each boot, so a value that is in the repo can
  // never sign a session that a deployed copy of this app would accept.
  if (nodeEnv !== 'test') {
    console.warn('[api] JWT_SECRET is not set to a private value, using a temporary secret for this run');
  }
  return crypto.randomBytes(48).toString('hex');
}

// One proxy sits in front of the API on Vercel (and on Render, Railway and Fly). Trusting
// the forwarded address there is what makes the rate limits per visitor instead of one
// shared bucket; trusting it where the API is reachable directly would let a client pick
// its own address, so the default stays 0 everywhere else.
const defaultTrustProxy = onVercel ? 1 : 0;
const parsedTrustProxy = process.env.TRUST_PROXY === undefined ? defaultTrustProxy : Number(process.env.TRUST_PROXY);
const trustProxy = Number.isFinite(parsedTrustProxy) ? parsedTrustProxy : defaultTrustProxy;

const clientOrigin = (process.env.CLIENT_ORIGIN || 'http://localhost:5174')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

if (nodeEnv === 'production' && clientOrigin.some((origin) => origin.includes('localhost'))) {
  console.warn(
    '[api] CLIENT_ORIGIN still points at localhost: set it to the deployed site address, ' +
      'or the browser will refuse every request from the real site.'
  );
}

const env = {
  nodeEnv,
  isProduction: nodeEnv === 'production',
  // True on Vercel, including `vercel dev`. Code that must behave differently without a
  // long-lived process (the Mongo connection) reads this.
  isServerless: onVercel,
  port: Number(process.env.PORT || 4100),
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/aboelanin',
  jwtSecret: resolveJwtSecret(),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '30d',
  clientOrigin,
  trustProxy,
  appUrl: (process.env.APP_URL || 'http://localhost:5174').replace(/\/+$/, ''),
  // how long a password reset link stays alive (minutes)
  resetTokenTtlMinutes: (() => {
    const raw = Number(process.env.RESET_TOKEN_TTL_MINUTES);
    if (!Number.isFinite(raw) || raw <= 0) return 30;
    return Math.min(Math.max(Math.round(raw), 5), 24 * 60);
  })(),
  brevo: {
    apiKey: process.env.BREVO_API_KEY || '',
    senderEmail: process.env.BREVO_SENDER_EMAIL || 'abdulazizahmed2310@gmail.com',
    senderName: process.env.BREVO_SENDER_NAME || 'أبوالعنين أكاديمي',
  },
};

module.exports = env;
