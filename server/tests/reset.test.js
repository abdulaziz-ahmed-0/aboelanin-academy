const request = require('supertest');
const express = require('express');
const { api, makeUser } = require('./helpers');
const mailer = require('../src/services/mailer.service');
const PasswordReset = require('../src/models/PasswordReset');
const User = require('../src/models/User');
const { createResetLimiters } = require('../src/middleware/resetLimit');

/** Captures what the reset email would have contained. */
function captureMail() {
  const sent = [];
  const spy = jest.spyOn(mailer, 'send').mockImplementation(async (payload) => {
    sent.push(payload);
    return { ok: true };
  });
  const configured = jest.spyOn(mailer, 'isConfigured').mockReturnValue(true);
  return {
    sent,
    restore() {
      spy.mockRestore();
      configured.mockRestore();
    },
    token() {
      const last = sent[sent.length - 1];
      const match = last && last.text.match(/token=([a-f0-9]{64})/);
      return match ? match[1] : '';
    },
  };
}

describe('Password reset', () => {
  let mail;

  beforeEach(() => {
    mail = captureMail();
  });

  afterEach(() => {
    mail.restore();
  });

  test('answers the same way whether or not the account exists', async () => {
    await makeUser({ email: 'known@test.dev' });

    const known = await api().post('/api/auth/forgot-password').send({ email: 'known@test.dev' });
    const unknown = await api().post('/api/auth/forgot-password').send({ email: 'nobody@test.dev' });

    expect(known.status).toBe(200);
    expect(unknown.status).toBe(200);
    expect(known.body).toEqual(unknown.body);
    expect(known.body.message).toContain('لو فيه حساب بالبريد ده');
    expect(known.body.message).toContain('30 دقيقة');
    // only the real account produced an email
    expect(mail.sent).toHaveLength(1);
    expect(mail.sent[0].to).toBe('known@test.dev');
  });

  test('stores only the hash of the token, never the token itself', async () => {
    await makeUser({ email: 'known@test.dev' });
    await api().post('/api/auth/forgot-password').send({ email: 'known@test.dev' });
    const token = mail.token();
    expect(token).toHaveLength(64);

    const rows = await PasswordReset.find({});
    expect(rows).toHaveLength(1);
    expect(rows[0].tokenHash).not.toBe(token);
    expect(JSON.stringify(rows[0].toObject())).not.toContain(token);
  });

  test('the email is Arabic, right to left, and carries the configured lifetime', async () => {
    await makeUser({ email: 'known@test.dev', name: 'مريم أحمد' });
    await api().post('/api/auth/forgot-password').send({ email: 'known@test.dev' });
    const email = mail.sent[0];

    expect(email.subject).toContain('إعادة تعيين كلمة السر');
    expect(email.html).toContain('dir="rtl"');
    expect(email.html).toContain('مريم أحمد');
    expect(email.html).toContain('/reset-password?token=');
    expect(email.text).toContain('/reset-password?token=');
    // the lifetime comes from RESET_TOKEN_TTL_MINUTES (30 by default)
    expect(email.html).toContain('30');
    expect(email.text).toContain('30');
    expect(email.text).toContain('مرة واحدة');
  });

  test('resets the password and signs the student in with the new one', async () => {
    await makeUser({ email: 'known@test.dev', password: 'Password123' });
    await api().post('/api/auth/forgot-password').send({ email: 'known@test.dev' });
    const token = mail.token();

    const check = await api().get('/api/auth/reset-password/check').query({ token });
    expect(check.body).toMatchObject({ valid: true, reason: null });

    const reset = await api().post('/api/auth/reset-password').send({ token, password: 'NewPassword9' });
    expect(reset.status).toBe(200);
    expect(reset.body.message).toContain('كلمة السر اتغيرت');

    const old = await api().post('/api/auth/login').send({ email: 'known@test.dev', password: 'Password123' });
    expect(old.status).toBe(401);
    const fresh = await api().post('/api/auth/login').send({ email: 'known@test.dev', password: 'NewPassword9' });
    expect(fresh.status).toBe(200);
  });

  test('clears the login lockout along with the password', async () => {
    const { user } = await makeUser({ email: 'locked@test.dev', password: 'Password123' });
    await User.updateOne(
      { _id: user._id },
      { $set: { failedLogins: 8, lockUntil: new Date(Date.now() + 10 * 60 * 1000) } }
    );

    await api().post('/api/auth/forgot-password').send({ email: 'locked@test.dev' });
    await api().post('/api/auth/reset-password').send({ token: mail.token(), password: 'NewPassword9' });

    const login = await api().post('/api/auth/login').send({ email: 'locked@test.dev', password: 'NewPassword9' });
    expect(login.status).toBe(200);
    const saved = await User.findById(user._id).select('+failedLogins +lockUntil');
    expect(saved.failedLogins).toBe(0);
    expect(saved.lockUntil).toBeNull();
  });

  test('a link works once and only once', async () => {
    await makeUser({ email: 'known@test.dev', password: 'Password123' });
    await api().post('/api/auth/forgot-password').send({ email: 'known@test.dev' });
    const token = mail.token();

    const first = await api().post('/api/auth/reset-password').send({ token, password: 'FirstPass1' });
    expect(first.status).toBe(200);

    const second = await api().post('/api/auth/reset-password').send({ token, password: 'SecondPass2' });
    expect(second.status).toBe(400);
    expect(second.body.error.message).toContain('استخدم قبل كده');

    const check = await api().get('/api/auth/reset-password/check').query({ token });
    expect(check.body).toMatchObject({ valid: false, reason: 'used' });

    // the second password never took effect
    const login = await api().post('/api/auth/login').send({ email: 'known@test.dev', password: 'FirstPass1' });
    expect(login.status).toBe(200);
  });

  test('an expired link is refused with a clear reason', async () => {
    await makeUser({ email: 'known@test.dev', password: 'Password123' });
    await api().post('/api/auth/forgot-password').send({ email: 'known@test.dev' });
    const token = mail.token();

    await PasswordReset.updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });

    const check = await api().get('/api/auth/reset-password/check').query({ token });
    expect(check.body).toMatchObject({ valid: false, reason: 'expired' });
    expect(check.body.message).toContain('انتهت مدته');

    const reset = await api().post('/api/auth/reset-password').send({ token, password: 'NewPassword9' });
    expect(reset.status).toBe(400);
    expect(reset.body.error.message).toContain('انتهت مدته');
  });

  test('a made-up token is refused', async () => {
    const check = await api().get('/api/auth/reset-password/check').query({ token: 'a'.repeat(64) });
    expect(check.body).toMatchObject({ valid: false, reason: 'unknown' });
    const reset = await api().post('/api/auth/reset-password').send({ token: 'a'.repeat(64), password: 'NewPassword9' });
    expect(reset.status).toBe(400);
  });

  test('a short password is rejected before the token is touched', async () => {
    await makeUser({ email: 'known@test.dev', password: 'Password123' });
    await api().post('/api/auth/forgot-password').send({ email: 'known@test.dev' });
    const token = mail.token();

    const res = await api().post('/api/auth/reset-password').send({ token, password: '123' });
    expect(res.status).toBe(422);
    expect(res.body.error.details[0].field).toBe('password');

    // the token is still good after the failed attempt
    const check = await api().get('/api/auth/reset-password/check').query({ token });
    expect(check.body.valid).toBe(true);
  });

  test('a new request kills the previous link', async () => {
    await makeUser({ email: 'known@test.dev', password: 'Password123' });
    await api().post('/api/auth/forgot-password').send({ email: 'known@test.dev' });
    const first = mail.token();
    await api().post('/api/auth/forgot-password').send({ email: 'known@test.dev' });
    const second = mail.token();
    expect(second).not.toBe(first);

    const dead = await api().post('/api/auth/reset-password').send({ token: first, password: 'NewPassword9' });
    expect(dead.status).toBe(400);
    const alive = await api().post('/api/auth/reset-password').send({ token: second, password: 'NewPassword9' });
    expect(alive.status).toBe(200);
  });

  test('a reset ends every session that was signed before it', async () => {
    const { token: oldSession } = await makeUser({ email: 'known@test.dev', password: 'Password123' });

    const before = await api().get('/api/auth/me').set('Authorization', `Bearer ${oldSession}`);
    expect(before.status).toBe(200);

    await api().post('/api/auth/forgot-password').send({ email: 'known@test.dev' });
    await api().post('/api/auth/reset-password').send({ token: mail.token(), password: 'NewPassword9' });

    const after = await api().get('/api/auth/me').set('Authorization', `Bearer ${oldSession}`);
    expect(after.status).toBe(401);
    expect(after.body.error.message).toContain('سجّل دخول تاني');
  });

  test('changing the password while signed in keeps this session and ends the others', async () => {
    const { token: first } = await makeUser({ email: 'known@test.dev', password: 'Password123' });
    const second = (await api().post('/api/auth/login').send({ email: 'known@test.dev', password: 'Password123' })).body.token;

    const change = await api().patch('/api/auth/password').set('Authorization', `Bearer ${first}`).send({ currentPassword: 'Password123', newPassword: 'NewPassword9' });
    expect(change.status).toBe(200);
    expect(change.body.token).toEqual(expect.any(String));

    const kept = await api().get('/api/auth/me').set('Authorization', `Bearer ${change.body.token}`);
    expect(kept.status).toBe(200);
    const dropped = await api().get('/api/auth/me').set('Authorization', `Bearer ${second}`);
    expect(dropped.status).toBe(401);
  });

  test('says sending is not configured instead of failing with a 500', async () => {
    mail.restore();
    const spy = jest.spyOn(mailer, 'isConfigured').mockReturnValue(false);
    const res = await api().post('/api/auth/forgot-password').send({ email: 'known@test.dev' });
    expect(res.status).toBe(503);
    expect(res.body.error.message).toContain('إرسال الإيميل مش متظبط');
    spy.mockRestore();
    mail = captureMail();
  });

  test('a mail outage still answers like any other request', async () => {
    await makeUser({ email: 'known@test.dev' });
    mail.restore();
    const configured = jest.spyOn(mailer, 'isConfigured').mockReturnValue(true);
    const failing = jest.spyOn(mailer, 'send').mockResolvedValue({ ok: false, reason: 'http-401' });
    const res = await api().post('/api/auth/forgot-password').send({ email: 'known@test.dev' });
    expect(res.status).toBe(200);
    expect(res.body.message).toContain('لو فيه حساب بالبريد ده');
    failing.mockRestore();
    configured.mockRestore();
    mail = captureMail();
  });

  test('rejects a malformed email', async () => {
    const res = await api().post('/api/auth/forgot-password').send({ email: 'nope' });
    expect(res.status).toBe(422);
    expect(res.body.error.details[0].field).toBe('email');
  });
});

describe('Reset rate limiting', () => {
  function tinyApp(limits) {
    const app = express();
    // the test stands in for a proxy so each request can arrive from its own address
    app.set('trust proxy', true);
    app.use(express.json());
    const { ipLimiter, emailLimiter } = createResetLimiters(limits);
    app.post('/forgot', ipLimiter, emailLimiter, (req, res) => res.json({ ok: true }));
    return app;
  }

  test('stops one address after its limit', async () => {
    const app = tinyApp({ maxPerIp: 3, maxPerEmail: 100, windowMs: 60000 });
    for (let i = 0; i < 3; i += 1) {
      const res = await request(app).post('/forgot').send({ email: `a${i}@test.dev` });
      expect(res.status).toBe(200);
    }
    const blocked = await request(app).post('/forgot').send({ email: 'a9@test.dev' });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.message).toContain('استنى ربع ساعة');
  });

  test('stops one email across many addresses', async () => {
    const app = tinyApp({ maxPerIp: 100, maxPerEmail: 3, windowMs: 60000 });
    for (let i = 0; i < 3; i += 1) {
      const res = await request(app)
        .post('/forgot')
        .set('X-Forwarded-For', `10.0.0.${i}`)
        .send({ email: 'same@test.dev' });
      expect(res.status).toBe(200);
    }
    const blocked = await request(app).post('/forgot').set('X-Forwarded-For', '10.0.0.9').send({ email: 'same@test.dev' });
    expect(blocked.status).toBe(429);
  });
});
