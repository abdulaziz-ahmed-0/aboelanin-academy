/**
 * v41: a parent link now expires (90 days), and no English upload error reaches a
 * teacher. Both are security decisions the user made, so both get permanent tests.
 */
const { api, makeUser, makeTree } = require('./helpers');
const ParentLink = require('../src/models/ParentLink');
const uploads = require('../src/services/upload.service');

async function linkFor(token, label = 'أبو مريم') {
  const res = await api().post('/api/parent-links').set('Authorization', `Bearer ${token}`).send({ label });
  expect(res.status).toBe(201);
  return res.body.link;
}

describe('parent link expiry', () => {
  test('a new link lives 90 days and says so', async () => {
    await makeTree();
    const { token } = await makeUser({ email: 'v41-a@test.dev' });
    const link = await linkFor(token);
    const days = (new Date(link.expiresAt).getTime() - Date.now()) / (24 * 60 * 60 * 1000);
    expect(days).toBeGreaterThan(89);
    expect(days).toBeLessThan(91);
    expect(link.expired).toBe(false);

    const list = await api().get('/api/parent-links').set('Authorization', `Bearer ${token}`);
    expect(list.status).toBe(200);
    expect(list.body.items).toHaveLength(1);
    expect(list.body.items[0].expiresAt).toBeTruthy();
    expect(list.body.items[0].expired).toBe(false);
  });

  test('an expired link answers 410 in Arabic, and the report is not served', async () => {
    await makeTree();
    const { token } = await makeUser({ email: 'v41-b@test.dev' });
    const link = await linkFor(token);
    await ParentLink.updateOne({ token: link.token }, { expiresAt: new Date(Date.now() - 1000) });

    const res = await api().get(`/api/parent/${link.token}`);
    expect(res.status).toBe(410);
    expect(res.body.error.message).toContain('انتهى');
    expect(res.body.error.details.code).toBe('link-expired');
    expect(res.body.summary).toBeUndefined();
  });

  test('a link from before the expiry existed counts 90 days from its creation', async () => {
    await makeTree();
    const { token } = await makeUser({ email: 'v41-c@test.dev' });
    const link = await linkFor(token);
    // an old document: no expiresAt field at all
    await ParentLink.collection.updateOne({ token: link.token }, { $unset: { expiresAt: '' } });
    await ParentLink.collection.updateOne(
      { token: link.token },
      { $set: { createdAt: new Date(Date.now() - 91 * 24 * 60 * 60 * 1000) } },
    );
    const old = await api().get(`/api/parent/${link.token}`);
    expect([old.status, old.body.error && old.body.error.message]).toEqual([410, expect.stringContaining('انتهى')]);

    const fresh = await linkFor(token, 'ولي أمر تاني');
    await ParentLink.collection.updateOne({ token: fresh.token }, { $unset: { expiresAt: '' } });
    await ParentLink.collection.updateOne(
      { token: fresh.token },
      { $set: { createdAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000) } },
    );
    const stillGood = await api().get(`/api/parent/${fresh.token}`);
    expect(stillGood.status).toBe(200);
    expect(stillGood.body.student).toBeTruthy();
  });

  test('a student can always make another link, and revoking one keeps the other', async () => {
    await makeTree();
    const { token } = await makeUser({ email: 'v41-d@test.dev' });
    const first = await linkFor(token);
    const second = await linkFor(token, 'أمه');
    const list = await api().get('/api/parent-links').set('Authorization', `Bearer ${token}`);
    expect(list.body.items).toHaveLength(2);

    const gone = await api().delete(`/api/parent-links/${first.id}`).set('Authorization', `Bearer ${token}`);
    expect(gone.status).toBe(200);
    expect(gone.body.link.id).toBe(first.id);

    const after = await api().get('/api/parent-links').set('Authorization', `Bearer ${token}`);
    expect(after.body.items.map((row) => row.id)).toEqual([second.id]);
    // the revoked link is dead too
    const dead = await api().get(`/api/parent/${first.token}`);
    expect(dead.status).toBe(404);
  });
});

describe('upload errors speak Arabic', () => {
  const cases = [
    ['Vercel Blob: The size of the file is too large, maximum size is 26214400 bytes', 'أكبر من المسموح'],
    ['Invalid content type: application/zip', 'نوع الملف'],
    ['Unauthorized: missing token', 'الرفع مش متاح'],
    ['This store has reached its limit', 'مساحة الرفع'],
    ['fetch failed: network timeout', 'النت فصل'],
    ['something nobody expected', 'الرفع مش ناجح'],
  ];

  test.each(cases)('%s', (raw, expected) => {
    const message = uploads.arabicUploadError(new Error(raw));
    expect(message).toContain(expected);
    // no English error sentence survives the mapping (PDF and Word are file formats)
    expect(message).not.toMatch(/invalid|unauthorized|failed|error|maximum|content type|store|timeout|exceeded/i);
  });

  test('the upload route answers in Arabic when the store is not configured', async () => {
    const { makeAdmin } = require('./helpers');
    const { token } = await makeAdmin({ email: 'v41-admin@test.dev' });
    const res = await api()
      .post('/api/admin/uploads')
      .set('Authorization', `Bearer ${token}`)
      .send({ type: 'blob.generate-client-token', payload: { pathname: 'memos/x.pdf', clientPayload: '{"folder":"memos"}' } });
    expect(res.status).toBe(400);
    expect(/[A-Za-z]{4,}/.test(res.body.error.message)).toBe(false);
  });
});

describe('mail provider: SMTP first, Brevo as the fallback', () => {
  const mailer = require('../src/services/mailer.service');
  const saved = { ...process.env };

  beforeEach(() => {
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
    delete process.env.SMTP_PORT;
    delete process.env.SMTP_SECURE;
    mailer.resetTransportFactory();
  });

  afterAll(() => {
    process.env = saved;
    mailer.resetTransportFactory();
  });

  test('SMTP settings win when they are there', () => {
    process.env.SMTP_HOST = 'smtp.gmail.com';
    process.env.SMTP_USER = 'abdulazizahmed2310@gmail.com';
    process.env.SMTP_PASS = 'app-password';
    expect(mailer.provider()).toBe('smtp');
    expect(mailer.smtpConfig()).toMatchObject({ host: 'smtp.gmail.com', port: 465, secure: true });
    expect(mailer.smtpConfig().fromEmail).toBe('abdulazizahmed2310@gmail.com');
  });

  test('587 means STARTTLS, not implicit TLS', () => {
    process.env.SMTP_HOST = 'smtp.gmail.com';
    process.env.SMTP_PORT = '587';
    process.env.SMTP_USER = 'x@gmail.com';
    process.env.SMTP_PASS = 'p';
    expect(mailer.smtpConfig().secure).toBe(false);
  });

  test('a half-filled SMTP setup is ignored instead of breaking the send', () => {
    process.env.SMTP_HOST = 'smtp.gmail.com';
    expect(mailer.provider()).toBeNull();
  });

  test('the reset email goes out with the Arabic sender name and a reply-to', async () => {
    process.env.SMTP_HOST = 'smtp.gmail.com';
    process.env.SMTP_USER = 'abdulazizahmed2310@gmail.com';
    process.env.SMTP_PASS = 'app-password';
    const sent = [];
    mailer.setTransportFactory(() => ({ sendMail: async (message) => { sent.push(message); } }));

    const result = await mailer.send({ to: 'parent@test.dev', subject: 'تجربة', html: '<p>hi</p>', text: 'hi' });
    expect(result).toEqual({ ok: true, provider: 'smtp' });
    expect(sent).toHaveLength(1);
    expect(sent[0].from).toContain('أبوالعنين أكاديمي');
    expect(sent[0].from).toContain('abdulazizahmed2310@gmail.com');
    expect(sent[0].replyTo).toBe('abdulazizahmed2310@gmail.com');
    expect(sent[0].to).toBe('parent@test.dev');
  });

  test('a failing SMTP send returns a reason instead of throwing', async () => {
    process.env.SMTP_HOST = 'smtp.gmail.com';
    process.env.SMTP_USER = 'abdulazizahmed2310@gmail.com';
    process.env.SMTP_PASS = 'wrong';
    mailer.setTransportFactory(() => ({ sendMail: async () => { throw Object.assign(new Error('Invalid login'), { code: 'EAUTH' }); } }));

    const result = await mailer.send({ to: 'parent@test.dev', subject: 's', html: 'h', text: 't' });
    expect(result).toEqual({ ok: false, reason: 'smtp-failed', provider: 'smtp' });
  });
});

describe('password reset never emails an address without an account', () => {
  const mailer = require('../src/services/mailer.service');
  const User = require('../src/models/User');

  test('an unknown address gets the same reply and no email', async () => {
    await makeTree();
    const spy = jest.spyOn(mailer, 'send').mockResolvedValue({ ok: true, provider: 'smtp' });
    jest.spyOn(mailer, 'isConfigured').mockReturnValue(true);

    const res = await api().post('/api/auth/forgot-password').send({ email: 'no-such-person@test.dev' });
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  test('a real account does get the email', async () => {
    await makeTree();
    const user = new User({ name: 'مريم', email: 'known-v41@test.dev', role: 'student' });
    await user.setPassword('Password123');
    await user.save();
    const spy = jest.spyOn(mailer, 'send').mockResolvedValue({ ok: true, provider: 'smtp' });
    jest.spyOn(mailer, 'isConfigured').mockReturnValue(true);

    const res = await api().post('/api/auth/forgot-password').send({ email: user.email });
    expect(res.status).toBe(200);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0].to).toBe('known-v41@test.dev');
    spy.mockRestore();
  });

  test('with nothing configured the answer is Arabic and names no provider', async () => {
    jest.spyOn(mailer, 'isConfigured').mockReturnValue(false);
    const res = await api().post('/api/auth/forgot-password').send({ email: 'known-v41@test.dev' });
    expect(res.status).toBe(503);
    expect(res.body.error.message).toContain('إرسال الإيميل مش متظبط');
    expect(res.body.error.message.toLowerCase()).not.toMatch(/brevo|gmail|smtp|vercel/);
  });
});
