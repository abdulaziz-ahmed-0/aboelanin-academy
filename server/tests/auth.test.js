const { api, makeUser, makeGrade } = require('./helpers');
const User = require('../src/models/User');
const Grade = require('../src/models/Grade');

describe('Authentication', () => {
  // a student account now needs a real grade, so every registration in this file has one
  beforeEach(async () => {
    if (!(await Grade.findOne({ slug: 'sec-2' }))) {
      await Grade.create({ slug: 'sec-2', title: 'الصف الثاني الثانوي', stage: 'secondary', stageTitle: 'المرحلة الثانوية', order: 1 });
    }
  });

  test('registers a student with a grade and returns a token', async () => {
    await makeGrade('prep-3');
    const res = await api().post('/api/auth/register').send({
      name: 'مريم أحمد',
      email: 'maryam@example.com',
      password: 'Password123',
      gradeSlug: 'sec-2',
      phone: '01011112222',
    });
    expect(res.status).toBe(201);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({ name: 'مريم أحمد', role: 'student' });
    expect(res.body.user.grade).toBeTruthy();
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  test('never lets a registration choose its own role', async () => {
    const res = await api().post('/api/auth/register').send({
      name: 'متسلل',
      email: 'sneaky@example.com',
      password: 'Password123',
      phone: '01011112222',
      role: 'admin',
      gradeSlug: 'sec-2',
    });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('student');
    const saved = await User.findOne({ email: 'sneaky@example.com' });
    expect(saved.role).toBe('student');
  });

  test('rejects a duplicate email', async () => {
    const payload = { name: 'مريم أحمد', email: 'maryam@example.com', password: 'Password123', phone: '01011112222', gradeSlug: 'sec-2' };
    await api().post('/api/auth/register').send(payload);
    const res = await api().post('/api/auth/register').send(payload);
    expect(res.status).toBe(409);
  });

  test('validates the registration payload', async () => {
    const res = await api().post('/api/auth/register').send({ name: 'م', email: 'not-an-email', password: '123' });
    expect(res.status).toBe(422);
    expect(res.body.error.details.map((d) => d.field).sort()).toEqual(['email', 'gradeSlug', 'name', 'password', 'phone']);
  });

  test('logs in and refuses a wrong password with the same message', async () => {
    await api().post('/api/auth/register').send({ name: 'مريم أحمد', email: 'maryam@example.com', password: 'Password123', phone: '01011112222', gradeSlug: 'sec-2' });
    const ok = await api().post('/api/auth/login').send({ email: 'maryam@example.com', password: 'Password123' });
    expect(ok.status).toBe(200);

    const wrongPassword = await api().post('/api/auth/login').send({ email: 'maryam@example.com', password: 'nope-nope' });
    const noSuchUser = await api().post('/api/auth/login').send({ email: 'ghost@example.com', password: 'nope-nope' });
    expect(wrongPassword.status).toBe(401);
    expect(noSuchUser.status).toBe(401);
    expect(wrongPassword.body.error.message).toBe(noSuchUser.body.error.message);
  });

  test('returns the signed in user and blocks without a token', async () => {
    const { token } = await makeUser({ email: 'me@test.dev' });
    const mine = await api().get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(mine.status).toBe(200);
    expect(mine.body.user.email).toBe('me@test.dev');

    const anonymous = await api().get('/api/auth/me');
    expect(anonymous.status).toBe(401);
  });

  test('rejects a tampered token', async () => {
    const { token } = await makeUser({ email: 'me@test.dev' });
    const res = await api().get('/api/auth/me').set('Authorization', `Bearer ${token.slice(0, -3)}abc`);
    expect(res.status).toBe(401);
  });

  test('updates the profile of the signed in student only', async () => {
    const { token } = await makeUser({ email: 'me@test.dev' });
    const res = await api().patch('/api/auth/me').set('Authorization', `Bearer ${token}`).send({ name: 'اسم جديد', phone: '01099998888' });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ name: 'اسم جديد', phone: '01099998888' });
  });

  test('changes the password only with the current one', async () => {
    const { token } = await makeUser({ email: 'me@test.dev' });
    const bad = await api().patch('/api/auth/password').set('Authorization', `Bearer ${token}`).send({ currentPassword: 'wrong', newPassword: 'NewPassword1' });
    expect(bad.status).toBe(400);
    const good = await api().patch('/api/auth/password').set('Authorization', `Bearer ${token}`).send({ currentPassword: 'Password123', newPassword: 'NewPassword1' });
    expect(good.status).toBe(200);
    const login = await api().post('/api/auth/login').send({ email: 'me@test.dev', password: 'NewPassword1' });
    expect(login.status).toBe(200);
  });
});
