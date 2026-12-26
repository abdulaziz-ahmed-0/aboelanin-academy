const { makeGrade, api, makeUser, makeAdmin } = require('./helpers');
const User = require('../src/models/User');
const PasswordReset = require('../src/models/PasswordReset');
const mailer = require('../src/services/mailer.service');
const bcrypt = require('bcryptjs');

function captureMail() {
  const sent = [];
  const send = jest.spyOn(mailer, 'send').mockImplementation(async (payload) => {
    sent.push(payload);
    return { ok: true };
  });
  const configured = jest.spyOn(mailer, 'isConfigured').mockReturnValue(true);
  return {
    sent,
    token: () => (sent[sent.length - 1].text.match(/token=([a-f0-9]{64})/) || [])[1],
    restore() {
      send.mockRestore();
      configured.mockRestore();
    },
  };
}

describe('Registration requires a phone number', () => {
  test('refuses a registration without one', async () => {
    await makeGrade('sec-2');
    const res = await api().post('/api/auth/register').send({
      name: 'مريم أحمد',
      email: 'maryam@example.com',
      password: 'Password123',
      gradeSlug: 'sec-2',
    });
    expect(res.status).toBe(422);
    expect(res.body.error.details).toEqual([{ field: 'phone', message: 'اكتب رقم الموبايل' }]);
  });

  test('refuses a phone that is not a number', async () => {
    const res = await api().post('/api/auth/register').send({
      name: 'مريم أحمد',
      email: 'maryam@example.com',
      password: 'Password123',
      phone: 'كلم ماما',
      gradeSlug: 'sec-2',
    });
    expect(res.status).toBe(422);
    expect(res.body.error.details[0].field).toBe('phone');
    expect(res.body.error.details[0].message).toContain('رقم الموبايل مش صحيح');
  });

  test('accepts a normal Egyptian number and keeps it', async () => {
    await makeGrade('sec-2');
    const res = await api().post('/api/auth/register').send({
      name: 'مريم أحمد',
      email: 'maryam@example.com',
      password: 'Password123',
      phone: '01012345678',
      gradeSlug: 'sec-2',
    });
    expect(res.status).toBe(201);
    expect(res.body.user.phone).toBe('01012345678');
  });
});

describe('Temporary password from the teacher', () => {
  test('only an admin can issue one', async () => {
    const { user } = await makeUser({ email: 'student@test.dev' });
    const student = await makeUser({ email: 'other@test.dev' });
    const res = await api().post(`/api/admin/students/${student.user._id}/temp-password`).set('Authorization', `Bearer ${user ? 'x' : ''}`);
    expect(res.status).toBe(401);
    const asStudent = await api().post(`/api/admin/students/${student.user._id}/temp-password`).set('Authorization', `Bearer ${(await makeUser({ email: 'third@test.dev' })).token}`);
    expect(asStudent.status).toBe(403);
  });

  test('returns a strong password once, stores only its hash, and forces a change', async () => {
    const admin = await makeAdmin();
    const { user } = await makeUser({ email: 'student@test.dev', password: 'OldPassword1' });

    const res = await api()
      .post(`/api/admin/students/${user._id}/temp-password`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(200);
    const password = res.body.password;
    expect(password).toEqual(expect.any(String));
    expect(password.length).toBeGreaterThanOrEqual(10);
    expect(password).toMatch(/[A-Z]/);
    expect(password).toMatch(/[0-9]/);
    expect(res.body.student.mustChangePassword).toBe(true);

    const saved = await User.findById(user._id).select('+passwordHash');
    expect(saved.passwordHash).not.toContain(password);
    expect(await bcrypt.compare(password, saved.passwordHash)).toBe(true);
    expect(saved.mustChangePassword).toBe(true);
    // the plain password is never stored anywhere on the document
    expect(JSON.stringify(saved.toObject())).not.toContain(password);

    // the response is the only place it ever appears
    const listed = await api().get('/api/admin/students').set('Authorization', `Bearer ${admin.token}`);
    expect(JSON.stringify(listed.body)).not.toContain(password);
    expect(listed.body.items.find((row) => row.id === String(user._id)).mustChangePassword).toBe(true);
  });

  test('clears the lockout and ends the old password and sessions', async () => {
    const admin = await makeAdmin();
    const { user, token: oldSession } = await makeUser({ email: 'student@test.dev', password: 'OldPassword1' });
    await User.updateOne({ _id: user._id }, { $set: { failedLogins: 8, lockUntil: new Date(Date.now() + 600000) } });

    const res = await api()
      .post(`/api/admin/students/${user._id}/temp-password`)
      .set('Authorization', `Bearer ${admin.token}`);

    const oldLogin = await api().post('/api/auth/login').send({ email: 'student@test.dev', password: 'OldPassword1' });
    expect(oldLogin.status).toBe(401);
    const newLogin = await api().post('/api/auth/login').send({ email: 'student@test.dev', password: res.body.password });
    expect(newLogin.status).toBe(200);
    expect(newLogin.body.user.mustChangePassword).toBe(true);

    const dead = await api().get('/api/auth/me').set('Authorization', `Bearer ${oldSession}`);
    expect(dead.status).toBe(401);
  });

  test('a temporary password blocks everything except changing it', async () => {
    const admin = await makeAdmin();
    const { user } = await makeUser({ email: 'student@test.dev', password: 'OldPassword1' });
    const temp = (await api()
      .post(`/api/admin/students/${user._id}/temp-password`)
      .set('Authorization', `Bearer ${admin.token}`)).body.password;
    const login = await api().post('/api/auth/login').send({ email: 'student@test.dev', password: temp });
    const token = login.body.token;

    const me = await api().get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(me.status).toBe(200);
    expect(me.body.user.mustChangePassword).toBe(true);

    const blocked = await api().get('/api/attempts').set('Authorization', `Bearer ${token}`);
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.message).toContain('لازم تغيّر كلمة السر المؤقتة');

    const change = await api()
      .patch('/api/auth/password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: temp, newPassword: 'MyOwnPassword1' });
    expect(change.status).toBe(200);
    expect(change.body.user.mustChangePassword).toBe(false);

    // the fresh token from the change opens the platform again
    const after = await api().get('/api/attempts').set('Authorization', `Bearer ${change.body.token}`);
    expect(after.status).toBe(200);
    const oldToken = await api().get('/api/attempts').set('Authorization', `Bearer ${token}`);
    expect(oldToken.status).toBe(401);
  });

  test('a temporary password cancels a reset link that was already sent', async () => {
    const mail = captureMail();
    try {
      const admin = await makeAdmin();
      const { user } = await makeUser({ email: 'student@test.dev', password: 'OldPassword1' });
      await api().post('/api/auth/forgot-password').send({ email: 'student@test.dev' });
      const link = mail.token();
      expect(link).toHaveLength(64);

      await api().post(`/api/admin/students/${user._id}/temp-password`).set('Authorization', `Bearer ${admin.token}`);

      const check = await api().get('/api/auth/reset-password/check').query({ token: link });
      expect(check.body.valid).toBe(false);
      const use = await api().post('/api/auth/reset-password').send({ token: link, password: 'Hijack12345' });
      expect(use.status).toBe(400);
      expect(await PasswordReset.countDocuments({ usedAt: null })).toBe(0);
    } finally {
      mail.restore();
    }
  });

  test('a link that outlived a password change is refused even if its row survived', async () => {
    const mail = captureMail();
    try {
      const { user } = await makeUser({ email: 'student@test.dev', password: 'OldPassword1' });
      await api().post('/api/auth/forgot-password').send({ email: 'student@test.dev' });
      const link = mail.token();
      // simulate a password change that left the row behind
      await User.updateOne({ _id: user._id }, { $set: { passwordChangedAt: new Date(Date.now() + 2000) } });

      const check = await api().get('/api/auth/reset-password/check').query({ token: link });
      expect(check.body).toMatchObject({ valid: false, reason: 'revoked' });
      expect(check.body.message).toContain('اتلغى لأن كلمة السر اتغيرت');
    } finally {
      mail.restore();
    }
  });

  test('a password change from the account page also cancels a reset link', async () => {
    const mail = captureMail();
    try {
      const { user, token } = await makeUser({ email: 'student@test.dev', password: 'OldPassword1' });
      await api().post('/api/auth/forgot-password').send({ email: 'student@test.dev' });
      const link = mail.token();

      await api()
        .patch('/api/auth/password')
        .set('Authorization', `Bearer ${token}`)
        .send({ currentPassword: 'OldPassword1', newPassword: 'NewPassword9' });

      const check = await api().get('/api/auth/reset-password/check').query({ token: link });
      expect(check.body.valid).toBe(false);
      expect(check.body.message).toContain('اطلب لينك جديد');
      expect(await PasswordReset.countDocuments({ user: user._id, usedAt: null })).toBe(0);
    } finally {
      mail.restore();
    }
  });
});
