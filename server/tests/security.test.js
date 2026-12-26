const { api, makeUser, makeAdmin, makeGrade, makeSubject, makeTree, makeQuestion, makeQuiz } = require('./helpers');
const Lesson = require('../src/models/Lesson');
const Quiz = require('../src/models/Quiz');
const Attempt = require('../src/models/Attempt');

async function twoGrades() {
  const first = await makeTree(); // sec-2 in the helper
  const other = await makeGrade('sec-3');
  const subject = await makeSubject(other, { title: 'الكيمياء' });
  const lesson = await Lesson.create({ subject: subject._id, title: 'درس صف تاني', youtubeId: 'kqRZv302PN4', order: 0 });
  const question = await makeQuestion(subject);
  const quiz = await makeQuiz(subject, [question], { title: 'كويز صف تاني' });
  return { mine: first, otherGrade: other, otherSubject: subject, otherLesson: lesson, otherQuiz: quiz };
}

describe('roles and grade isolation', () => {
  test('a student token is refused on every admin endpoint', async () => {
    await makeTree();
    const { token } = await makeUser({ email: 'sneaky@test.dev' });
    for (const path of ['/api/admin/stats', '/api/admin/lessons', '/api/admin/students', '/api/admin/upload-status']) {
      const res = await api().get(path).set('Authorization', `Bearer ${token}`);
      expect([403, 404]).toContain(res.status);
    }
    const write = await api().post('/api/admin/lessons').set('Authorization', `Bearer ${token}`).send({ title: 'درس', subject: 'x' });
    expect([403, 422]).toContain(write.status);
  });

  test('no token at all is refused on the admin area', async () => {
    const res = await api().get('/api/admin/stats');
    expect(res.status).toBe(401);
  });

  test('a student cannot open a lesson from another grade by its id', async () => {
    const { otherLesson, mine } = await twoGrades();
    const { token } = await makeUser({ email: 'other-grade@test.dev', grade: mine.grade._id });
    const res = await api().get(`/api/lessons/${otherLesson._id}`).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
    expect(res.body.error.details.code).toBe('grade-mismatch');
  });

  test('a student cannot write progress into another grade', async () => {
    const { otherLesson, mine } = await twoGrades();
    const { token } = await makeUser({ email: 'progress-thief@test.dev', grade: mine.grade._id });

    const put = await api()
      .put(`/api/lessons/${otherLesson._id}/progress`)
      .set('Authorization', `Bearer ${token}`)
      .send({ completed: true });
    expect(put.status).toBe(403);

    const del = await api().delete(`/api/lessons/${otherLesson._id}/progress`).set('Authorization', `Bearer ${token}`);
    expect(del.status).toBe(403);
  });

  test('a student cannot open a quiz from another grade', async () => {
    const { otherQuiz, mine } = await twoGrades();
    const { token } = await makeUser({ email: 'quiz-thief@test.dev', grade: mine.grade._id });
    const res = await api().get(`/api/quizzes/${otherQuiz._id}`).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
  });

  test('a student cannot read another student attempt', async () => {
    const { mine } = await twoGrades();
    const quiz = await makeQuiz(mine.subject, [await makeQuestion(mine.subject)], { title: 'كويز محروق' });
    const owner = await makeUser({ email: 'owner@test.dev' });
    const stranger = await makeUser({ email: 'stranger@test.dev' });

    const started = await api().post(`/api/quizzes/${quiz._id}/start`).set('Authorization', `Bearer ${owner.token}`);
    expect(started.status).toBe(201);
    const attemptId = started.body.attempt._id;

    const stolen = await api().get(`/api/attempts/${attemptId}`).set('Authorization', `Bearer ${stranger.token}`);
    expect(stolen.status).toBe(403);
  });
});

describe('answers never leave the server early', () => {
  test('a quiz paper carries no answer key', async () => {
    const { subject } = await makeTree();
    const question = await makeQuestion(subject, { explanation: 'سر الشرح' });
    const quiz = await makeQuiz(subject, [question], { title: 'كويز عادي' });
    const { token } = await makeUser({ email: 'paper@test.dev' });

    const res = await api().get(`/api/quizzes/${quiz._id}`).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    const paper = JSON.stringify(res.body.questions);
    expect(paper).not.toContain('correctIndex');
    expect(paper).not.toContain('سر الشرح');
    expect(paper).not.toContain('acceptedAnswers');
  });

  test('an exam paper stays hidden until the attempt starts', async () => {
    const { subject } = await makeTree();
    const question = await makeQuestion(subject);
    const quiz = await makeQuiz(subject, [question], { title: 'امتحان', kind: 'exam', durationMinutes: 30 });
    const { token } = await makeUser({ email: 'exam-paper@test.dev' });

    const before = await api().get(`/api/quizzes/${quiz._id}`).set('Authorization', `Bearer ${token}`);
    expect(before.status).toBe(200);
    expect(before.body.questions).toEqual([]);
    expect(before.body.questionCount).toBe(1);

    const started = await api().post(`/api/quizzes/${quiz._id}/start`).set('Authorization', `Bearer ${token}`);
    expect(started.status).toBe(201);
    expect(started.body.questions).toHaveLength(1);
    expect(JSON.stringify(started.body.questions)).not.toContain('correctIndex');
  });
});

describe('exam rules on the server', () => {
  async function examAttempt(overrides = {}) {
    const { subject } = await makeTree();
    const question = await makeQuestion(subject);
    const quiz = await makeQuiz(subject, [question], { title: 'امتحان', kind: 'exam', durationMinutes: 30, ...overrides });
    const student = await makeUser({ email: `exam-${Math.random().toString(36).slice(2, 8)}@test.dev` });
    const started = await api().post(`/api/quizzes/${quiz._id}/start`).set('Authorization', `Bearer ${student.token}`);
    return { quiz, question, student, attempt: started.body.attempt };
  }

  test('a late submit grades the saved answers, not the late payload', async () => {
    const { quiz, question, student, attempt } = await examAttempt();
    // the deadline passes while the student is still on the page
    await Attempt.updateOne({ _id: attempt._id }, { $set: { expiresAt: new Date(Date.now() - 60 * 1000) } });

    const res = await api()
      .post(`/api/attempts/${attempt._id}/submit`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ answers: [{ questionId: String(question._id), value: String(question.correctIndex) }] });

    expect(res.status).toBe(200);
    expect(res.body.attempt.autoSubmitted).toBe(true);
    expect(res.body.attempt.percent).toBe(0);
  });

  test('an attempt cannot be submitted twice', async () => {
    const { question, student, attempt } = await examAttempt();
    const body = { answers: [{ questionId: String(question._id), value: String(question.correctIndex) }] };
    const first = await api().post(`/api/attempts/${attempt._id}/submit`).set('Authorization', `Bearer ${student.token}`).send(body);
    expect(first.status).toBe(200);
    const second = await api().post(`/api/attempts/${attempt._id}/submit`).set('Authorization', `Bearer ${student.token}`).send(body);
    expect(second.status).toBe(400);
  });

  test('answers cannot be saved after the deadline', async () => {
    const { question, student, attempt } = await examAttempt();
    await Attempt.updateOne({ _id: attempt._id }, { $set: { expiresAt: new Date(Date.now() - 60 * 1000) } });
    const res = await api()
      .patch(`/api/attempts/${attempt._id}/answers`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ answers: [{ questionId: String(question._id), value: String(question.correctIndex) }] });
    expect(res.status).toBe(400);
  });

  test('the allowed number of attempts is enforced', async () => {
    const { quiz, question, student, attempt } = await examAttempt({ attemptsAllowed: 1 });
    await api()
      .post(`/api/attempts/${attempt._id}/submit`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ answers: [{ questionId: String(question._id), value: String(question.correctIndex) }] });

    const again = await api().post(`/api/quizzes/${quiz._id}/start`).set('Authorization', `Bearer ${student.token}`);
    expect(again.status).toBe(400);
    expect(again.body.error.message).toContain('استهلكت كل المحاولات');
  });

  test('an exam before its window is closed', async () => {
    const { subject } = await makeTree();
    const question = await makeQuestion(subject);
    const quiz = await makeQuiz(subject, [question], {
      title: 'امتحان بكرة',
      kind: 'exam',
      durationMinutes: 30,
      windowFrom: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });
    const { token } = await makeUser({ email: 'early@test.dev' });
    const res = await api().get(`/api/quizzes/${quiz._id}`).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
    const start = await api().post(`/api/quizzes/${quiz._id}/start`).set('Authorization', `Bearer ${token}`);
    expect(start.status).toBe(403);
  });
});

describe('what a student hands in', () => {
  test('a javascript: link on a lesson is refused', async () => {
    const { subject } = await makeTree();
    const admin = await makeAdmin();
    const res = await api()
      .post('/api/admin/lessons')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        title: 'درس بلينك مشبوه',
        subject: String(subject._id),
        youtubeUrl: 'https://www.youtube.com/watch?v=kqRZv302PN4',
        resources: [{ label: 'ملف', url: 'javascript:alert(1)', type: 'link' }],
      });
    expect(res.status).toBe(400);
    expect(await Lesson.countDocuments({ title: 'درس بلينك مشبوه' })).toBe(0);
  });

  test('a javascript: memo link is refused', async () => {
    const { subject } = await makeTree();
    const admin = await makeAdmin();
    const res = await api()
      .post('/api/admin/lessons')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        title: 'درس بمذكرة مشبوهة',
        subject: String(subject._id),
        youtubeUrl: 'https://www.youtube.com/watch?v=kqRZv302PN4',
        pdfUrl: 'javascript:alert(1)',
      });
    expect(res.status).toBe(400);
  });

  test('a normal https resource is accepted', async () => {
    const { subject } = await makeTree();
    const admin = await makeAdmin();
    const res = await api()
      .post('/api/admin/lessons')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        title: 'درس بملف عادي',
        subject: String(subject._id),
        youtubeUrl: 'https://www.youtube.com/watch?v=kqRZv302PN4',
        pdfUrl: 'https://example.com/memo.pdf',
        resources: [{ label: 'ملف', url: 'https://example.com/extra.pdf', type: 'pdf' }],
      });
    expect(res.status).toBe(201);
    expect(res.body.item.resources[0].url).toBe('https://example.com/extra.pdf');
  });
});

// The v31 rule, locked down so a later change cannot quietly widen it again:
// a student sees their own grade everywhere - the catalog, the grade page and the
// subject page - while a guest sees the shop window and the admin sees everything.
describe('the catalog shows a student their own grade only', () => {
  test('the catalog for a student carries one grade', async () => {
    const { mine, otherGrade } = await twoGrades();
    const { token } = await makeUser({ email: 'catalog-own@test.dev', grade: mine.grade._id });
    const res = await api().get('/api/catalog').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.grades.map((grade) => grade.slug)).toEqual([mine.grade.slug]);
    expect(res.body.grades.some((grade) => grade.slug === otherGrade.slug)).toBe(false);
  });

  test('the catalog for a guest and for the teacher carries every grade', async () => {
    const { mine, otherGrade } = await twoGrades();
    const guest = await api().get('/api/catalog');
    expect(guest.status).toBe(200);
    const slugs = guest.body.grades.map((grade) => grade.slug);
    expect(slugs).toContain(mine.grade.slug);
    expect(slugs).toContain(otherGrade.slug);

    const admin = await makeAdmin();
    const asAdmin = await api().get('/api/catalog').set('Authorization', `Bearer ${admin.token}`);
    expect(asAdmin.body.grades.length).toBe(guest.body.grades.length);
  });

  test('another grade page and another subject page are refused', async () => {
    const { mine, otherGrade, otherSubject } = await twoGrades();
    const { token } = await makeUser({ email: 'grade-wall@test.dev', grade: mine.grade._id });

    const grade = await api().get(`/api/grades/${otherGrade.slug}`).set('Authorization', `Bearer ${token}`);
    expect(grade.status).toBe(403);
    expect(grade.body.error.details.code).toBe('grade-mismatch');

    const subject = await api().get(`/api/subjects/${otherSubject.slug}`).set('Authorization', `Bearer ${token}`);
    expect(subject.status).toBe(403);
  });

  test('the trial exam stays open to a guest, the paid ones do not', async () => {
    const { subject } = await makeTree();
    const question = await makeQuestion(subject);
    const free = await makeQuiz(subject, [question], { title: 'امتحان تجريبي', kind: 'exam', durationMinutes: 10, isFreeForAll: true });
    const paid = await makeQuiz(subject, [question], { title: 'امتحان الصف', kind: 'exam', durationMinutes: 10 });

    const catalog = await api().get('/api/catalog');
    expect(catalog.body.trialExams.map((exam) => String(exam.id))).toContain(String(free._id));

    const guestFree = await api().get(`/api/quizzes/${free._id}`);
    expect(guestFree.status).toBe(200);
    const guestPaid = await api().get(`/api/quizzes/${paid._id}`);
    expect(guestPaid.status).toBe(401);
  });
});

// Fail-open on a missing grade: a student whose grade is null (or points at a grade that
// was rebuilt with new ids) must see nothing, not everything.
describe('a student with no grade is refused, never let through', () => {
  async function studentWithoutGrade(email) {
    const { mine } = await twoGrades();
    const { token, user } = await makeUser({ email, grade: null });
    return { token, user, mine };
  }

  test('registration refuses an empty grade', async () => {
    const res = await api().post('/api/auth/register').send({
      name: 'طالب من غير صف', email: `nograde.${Date.now()}@test.dev`, phone: '01000001234', password: 'Password123', gradeSlug: '',
    });
    expect(res.status).toBe(422);
    const bad = await api().post('/api/auth/register').send({
      name: 'طالب بصف غلط', email: `nograde2.${Date.now()}@test.dev`, phone: '01000001235', password: 'Password123', gradeSlug: 'no-such-grade',
    });
    expect(bad.status).toBe(400);
  });

  test('the catalog is empty for them', async () => {
    const { token } = await studentWithoutGrade('nograde-catalog@test.dev');
    const res = await api().get('/api/catalog').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.grades).toEqual([]);
  });

  test('the grade list is empty for them', async () => {
    const { token } = await studentWithoutGrade('nograde-grades@test.dev');
    const res = await api().get('/api/grades').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.grades).toEqual([]);
  });

  test('a lesson, its progress and a quiz are refused', async () => {
    const { token, mine } = await studentWithoutGrade('nograde-lesson@test.dev');
    const lesson = await api().get(`/api/lessons/${mine.lesson._id}`).set('Authorization', `Bearer ${token}`);
    expect(lesson.status).toBe(403);
    expect(lesson.body.error.details.code).toBe('grade-missing');

    const progress = await api()
      .put(`/api/lessons/${mine.lesson._id}/progress`)
      .set('Authorization', `Bearer ${token}`)
      .send({ completed: true });
    expect(progress.status).toBe(403);

    const question = await makeQuestion(mine.subject);
    const quiz = await makeQuiz(mine.subject, [question], { title: 'كويز محمي' });
    const paper = await api().get(`/api/quizzes/${quiz._id}`).set('Authorization', `Bearer ${token}`);
    expect(paper.status).toBe(403);
    const start = await api().post(`/api/quizzes/${quiz._id}/start`).set('Authorization', `Bearer ${token}`);
    expect(start.status).toBe(403);
  });

  test('the dashboard shows no subjects and asks for a grade', async () => {
    const { token } = await studentWithoutGrade('nograde-dash@test.dev');
    const res = await api().get('/api/me/dashboard').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.subjects).toEqual([]);
    expect(res.body.needsGrade).toBe(true);
  });

  test('a student grade list carries only their grade', async () => {
    const { mine, otherGrade } = await twoGrades();
    const { token } = await makeUser({ email: 'one-grade@test.dev', grade: mine.grade._id });
    const res = await api().get('/api/grades').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.grades.map((grade) => grade.slug)).toEqual([mine.grade.slug]);
    expect(res.body.grades.some((grade) => grade.slug === otherGrade.slug)).toBe(false);
  });
});
