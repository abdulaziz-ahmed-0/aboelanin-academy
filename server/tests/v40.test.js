/**
 * v40 regressions: quiz autosave on every quiz kind, the subject's own exams
 * section, lesson-only quizzes, the parent report average, grade-scoped stats,
 * and the password rule. Each one is a bug that was found in testing; the test
 * exists so it cannot come back silently.
 */
const { api, makeUser, makeTree, makeSubject, makeQuestion, makeQuiz, makeGrade } = require('./helpers');
const Attempt = require('../src/models/Attempt');
const Quiz = require('../src/models/Quiz');
const Subject = require('../src/models/Subject');

describe('P2-5 autosave is not exam-only', () => {
  test('a practice quiz keeps its answers between requests', async () => {
    const { subject, mcq } = await makeTree().then(async (tree) => ({
      ...tree,
      mcq: await makeQuestion(tree.subject, { type: 'mcq', options: ['أ', 'ب'], correctIndex: 0 }),
    }));
    const quiz = await makeQuiz(subject, [mcq], { kind: 'quiz' });
    const { token } = await makeUser({ email: 'autosave1@test.dev' });

    const start = await api().post(`/api/quizzes/${quiz._id}/start`).set('Authorization', `Bearer ${token}`);
    expect(start.status).toBe(201);
    const attemptId = start.body.attempt._id;

    const save = await api()
      .patch(`/api/attempts/${attemptId}/answers`)
      .set('Authorization', `Bearer ${token}`)
      .send({ answers: [{ questionId: String(mcq._id), value: '0' }] });
    expect(save.status).toBe(200);
    expect(save.body.saved).toBe(1);
    expect(save.body.savedAt).toBeTruthy();

    // a refresh asks the same quiz again: the answers and the save time come back
    const again = await api().get(`/api/quizzes/${quiz._id}`).set('Authorization', `Bearer ${token}`);
    expect(again.status).toBe(200);
    expect(again.body.openAttempt).not.toBeNull();
    expect(again.body.openAttempt.answers).toEqual([{ questionId: String(mcq._id), value: '0' }]);
    expect(again.body.openAttempt.savedAt).toBeTruthy();
  });
});

describe('P2-1 the subject page carries its own exams', () => {
  test('a quiz with no section is listed in standaloneQuizzes, not inside a unit', async () => {
    const { subject, mcq } = await makeTree().then(async (tree) => ({
      ...tree,
      mcq: await makeQuestion(tree.subject),
    }));
    const unitExam = await makeQuiz(subject, [mcq], { kind: 'exam', title: 'امتحان الوحدة', durationMinutes: 30 });
    const { token } = await makeUser({ email: 'subject1@test.dev' });

    const res = await api().get(`/api/subjects/${subject.slug}`).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    const ids = res.body.standaloneQuizzes.map((quiz) => String(quiz.id));
    expect(ids).toContain(String(unitExam._id));
    // and it is not double counted inside a section
    const insideSections = res.body.units.flatMap((unit) => unit.sections.flatMap((section) => section.quizzes.map((q) => String(q.id))));
    expect(insideSections).not.toContain(String(unitExam._id));
    expect(res.body.stats.quizCount).toBe(res.body.standaloneQuizzes.length + insideSections.length);
  });
});

describe('P2-4 a lesson shows its own quizzes only', () => {
  test('a lesson with no section does not inherit the subject-level exams', async () => {
    const tree = await makeTree();
    const subject = tree.subject;
    const mcq = await makeQuestion(subject);
    const unitExam = await makeQuiz(subject, [mcq], { kind: 'exam', title: 'امتحان الوحدة', durationMinutes: 30 });
    const ownQuiz = await makeQuiz(subject, [mcq], { kind: 'quiz', title: 'كويز الدرس', lesson: tree.lesson._id });

    const { token } = await makeUser({ email: 'lesson1@test.dev', grade: tree.grade });
    const res = await api().get(`/api/lessons/${tree.lesson._id}`).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    const ids = res.body.quizzes.map((quiz) => String(quiz.id));
    expect(ids).toContain(String(ownQuiz._id));
    expect(ids).not.toContain(String(unitExam._id));
  });
});

describe('P2-2 the parent report does not invent a 0% average', () => {
  test('no graded attempts means a null average, not zero', async () => {
    const tree = await makeTree();
    const { token } = await makeUser({ email: 'parent1@test.dev' });

    const link = await api().post('/api/parent-links').set('Authorization', `Bearer ${token}`).send({ label: 'أبو مريم' });
    expect(link.status).toBe(201);

    const report = await api().get(`/api/parent/${link.body.link.token}`);
    expect(report.status).toBe(200);
    expect(report.body.summary.averageScore).toBeNull();
  });
});

describe('P2-3 a grade change does not mix the old grade into the stats', () => {
  test('attempts from the previous grade stay out of the dashboard', async () => {
    const oldGrade = await makeGrade('prep-3');
    const newGrade = await makeGrade('sec-1');
    const oldSubject = await makeSubject(oldGrade);
    const newSubject = await makeSubject(newGrade);
    const question = await makeQuestion(oldSubject);
    const oldQuiz = await makeQuiz(oldSubject, [question], { kind: 'quiz' });

    const { user, token } = await makeUser({ email: 'gradechange@test.dev', grade: oldGrade });
    await Attempt.create({
      user: user._id,
      quiz: oldQuiz._id,
      subject: oldSubject._id,
      status: 'submitted',
      submittedAt: new Date(),
      percent: 90,
      answers: [],
    });

    const before = await api().get('/api/me/dashboard').set('Authorization', `Bearer ${token}`);
    expect(before.body.recentAttempts).toHaveLength(1);

    // the student moves to another grade
    await api().patch('/api/auth/me').set('Authorization', `Bearer ${token}`).send({ gradeSlug: 'sec-1' });
    const moved = await require('../src/models/User').findById(user._id);
    moved.grade = newGrade._id;
    await moved.save();

    const after = await api().get('/api/me/dashboard').set('Authorization', `Bearer ${token}`);
    expect(after.status).toBe(200);
    expect(after.body.recentAttempts).toHaveLength(0);
    expect(after.body.subjects.map((row) => String(row.id))).toContain(String(newSubject._id));
  });
});

describe('L-1 a weak password is refused', () => {
  test('«12345678» is not a password', async () => {
    const grade = await makeGrade('sec-2');
    const res = await api().post('/api/auth/register').send({
      name: 'طالب جديد',
      email: 'weak@test.dev',
      password: '12345678',
      phone: '01012345678',
      gradeSlug: grade.slug,
    });
    expect(res.status).toBe(422);
    expect(JSON.stringify(res.body)).toContain('كلمة السر');
  });

  test('eight letters with no digit is refused too', async () => {
    const grade = await makeGrade('sec-2');
    const res = await api().post('/api/auth/register').send({
      name: 'طالب جديد',
      email: 'weak2@test.dev',
      password: 'abcdefgh',
      phone: '01012345678',
      gradeSlug: grade.slug,
    });
    expect(res.status).toBe(422);
  });

  test('a normal password still registers', async () => {
    const grade = await makeGrade('sec-2');
    const res = await api().post('/api/auth/register').send({
      name: 'طالب جديد',
      email: 'strong@test.dev',
      password: 'Maryam2026',
      phone: '01012345678',
      gradeSlug: grade.slug,
    });
    expect(res.status).toBe(201);
  });
});
