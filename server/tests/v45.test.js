/**
 * v45: the teacher can delete a student account, and everything that belonged to it
 * goes with it. An admin account can never be deleted through this route.
 */
const { api, makeAdmin, makeUser, makeTree, makeQuestion, makeQuiz } = require('./helpers');
const User = require('../src/models/User');
const Attempt = require('../src/models/Attempt');
const LessonProgress = require('../src/models/LessonProgress');
const ParentLink = require('../src/models/ParentLink');
const PasswordReset = require('../src/models/PasswordReset');

async function studentWithHistory(email = 'v45-student@test.dev') {
  const tree = await makeTree();
  const student = await makeUser({ email, name: 'طالب للحذف' });
  const question = await makeQuestion(tree.subject);
  const quiz = await makeQuiz(tree.subject, [question], { kind: 'quiz' });

  const started = await api().post(`/api/quizzes/${quiz._id}/start`).set('Authorization', `Bearer ${student.token}`);
  await api()
    .post(`/api/attempts/${started.body.attempt._id}/submit`)
    .set('Authorization', `Bearer ${student.token}`)
    .send({ answers: [{ questionId: String(question._id), value: '1' }] });

  await LessonProgress.create({
    user: student.user._id,
    lesson: tree.lesson._id,
    subject: tree.subject._id,
    section: tree.lesson.section,
    watchedPercent: 50,
  });
  const link = await api().post('/api/parent-links').set('Authorization', `Bearer ${student.token}`).send({ label: 'أبوه' });
  await PasswordReset.create({
    user: student.user._id,
    tokenHash: 'hash-for-the-test',
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  });

  return { student, tree, quiz, parentToken: link.body.link.token };
}

describe('deleting a student', () => {
  test('the account and every record that belonged to it are gone', async () => {
    const admin = await makeAdmin({ email: 'v45-admin@test.dev' });
    const { student, parentToken } = await studentWithHistory();

    const before = {
      attempts: await Attempt.countDocuments({ user: student.user._id }),
      progress: await LessonProgress.countDocuments({ user: student.user._id }),
      links: await ParentLink.countDocuments({ student: student.user._id }),
      resets: await PasswordReset.countDocuments({ user: student.user._id }),
    };
    expect(before.attempts).toBeGreaterThan(0);
    expect(before.progress).toBeGreaterThan(0);
    expect(before.links).toBe(1);
    expect(before.resets).toBe(1);

    const res = await api()
      .delete(`/api/admin/students/${student.user._id}`)
      .set('Authorization', `Bearer ${admin.token}`);

    expect(res.status).toBe(200);
    expect(res.body.deleted.student.email).toBe('v45-student@test.dev');
    expect(res.body.deleted.attempts).toBe(before.attempts);
    expect(res.body.deleted.parentLinks).toBe(1);

    expect(await User.findById(student.user._id)).toBeNull();
    expect(await Attempt.countDocuments({ user: student.user._id })).toBe(0);
    expect(await LessonProgress.countDocuments({ user: student.user._id })).toBe(0);
    expect(await ParentLink.countDocuments({ student: student.user._id })).toBe(0);
    expect(await PasswordReset.countDocuments({ user: student.user._id })).toBe(0);

    // the parent link he had shared stopped working too
    const report = await api().get(`/api/parent/${parentToken}`);
    expect(report.status).toBe(404);

    // and the account cannot sign in any more
    const login = await api().post('/api/auth/login').send({ email: 'v45-student@test.dev', password: 'Password123' });
    expect(login.status).toBe(401);
  });

  test('the student disappears from the teacher list', async () => {
    const admin = await makeAdmin({ email: 'v45-admin2@test.dev' });
    const { student } = await studentWithHistory('v45-list@test.dev');

    const listBefore = await api().get('/api/admin/students').set('Authorization', `Bearer ${admin.token}`);
    expect(listBefore.body.items.some((row) => String(row.id) === String(student.user._id))).toBe(true);

    await api().delete(`/api/admin/students/${student.user._id}`).set('Authorization', `Bearer ${admin.token}`);

    const listAfter = await api().get('/api/admin/students').set('Authorization', `Bearer ${admin.token}`);
    expect(listAfter.body.items.some((row) => String(row.id) === String(student.user._id))).toBe(false);
  });

  test('an admin account cannot be deleted from this route', async () => {
    const admin = await makeAdmin({ email: 'v45-admin3@test.dev' });
    const other = await makeAdmin({ email: 'v45-admin4@test.dev' });

    const res = await api()
      .delete(`/api/admin/students/${other.user._id}`)
      .set('Authorization', `Bearer ${admin.token}`);

    expect(res.status).toBe(400);
    expect(res.body.error.message).toContain('حساب مستر');
    expect(await User.findById(other.user._id)).not.toBeNull();
  });

  test('a student id that does not exist is a 404', async () => {
    const admin = await makeAdmin({ email: 'v45-admin5@test.dev' });
    const missing = '65f000000000000000000000';
    const res = await api().delete(`/api/admin/students/${missing}`).set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(404);
  });

  test('a student cannot delete another student', async () => {
    const victim = await makeUser({ email: 'v45-victim@test.dev' });
    const attacker = await makeUser({ email: 'v45-attacker@test.dev' });
    const res = await api()
      .delete(`/api/admin/students/${victim.user._id}`)
      .set('Authorization', `Bearer ${attacker.token}`);
    expect(res.status).toBe(403);
    expect(await User.findById(victim.user._id)).not.toBeNull();
  });

  test('deleting one student leaves the others and the content alone', async () => {
    const admin = await makeAdmin({ email: 'v45-admin6@test.dev' });
    const keeper = await makeUser({ email: 'v45-keeper@test.dev' });
    const { student, tree } = await studentWithHistory('v45-gone@test.dev');

    await api().delete(`/api/admin/students/${student.user._id}`).set('Authorization', `Bearer ${admin.token}`);

    expect(await User.findById(keeper.user._id)).not.toBeNull();
    const lesson = await require('../src/models/Lesson').findById(tree.lesson._id);
    expect(lesson).not.toBeNull();
  });
});
