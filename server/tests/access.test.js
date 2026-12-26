const { api, makeUser, makeAdmin, makeGrade, makeSubject, makeTree, makeQuestion, makeQuiz } = require('./helpers');
const Attempt = require('../src/models/Attempt');

const GUEST = 'guest-key-abcdef123456';

function asGuest(request) {
  return request.set('X-Guest-Key', GUEST);
}

async function otherGradeTree() {
  const grade = await makeGrade('sec-3');
  const subject = await makeSubject(grade, { title: 'الكيمياء' });
  const Lesson = require('../src/models/Lesson');
  const lesson = await Lesson.create({
    subject: subject._id,
    title: 'درس صف تاني',
    description: 'مش للطالب ده',
    youtubeUrl: 'https://www.youtube.com/watch?v=aircAruvnKk',
    youtubeId: 'aircAruvnKk',
    isPublished: true,
  });
  const question = await makeQuestion(subject, { type: 'mcq', text: 'سؤال صف تاني', options: ['أ', 'ب'], correctIndex: 0 });
  const quiz = await makeQuiz(subject, [question], { kind: 'quiz' });
  return { grade, subject, lesson, quiz, question };
}

async function trialExam(overrides = {}) {
  const { subject } = await makeTree();
  const mcq = await makeQuestion(subject, { type: 'mcq', text: 'عاصمة مصر', options: ['القاهرة', 'أسوان'], correctIndex: 0 });
  const tf = await makeQuestion(subject, { type: 'truefalse', text: 'الشمس كوكب', options: ['صح', 'غلط'], correctIndex: null, correctBoolean: false });
  const quiz = await makeQuiz(subject, [mcq, tf], { kind: 'exam', durationMinutes: 15, isFreeForAll: true, ...overrides });
  return { subject, mcq, tf, quiz };
}

describe('Guests see the shop window only', () => {
  test('the catalog is public', async () => {
    const { grade, subject } = await makeTree();
    const res = await api().get('/api/catalog');
    expect(res.status).toBe(200);
    expect(res.body.grades.map((row) => row.slug)).toContain(grade.slug);
    const found = res.body.grades.find((row) => row.slug === grade.slug);
    expect(found.subjects.map((row) => row.slug)).toContain(subject.slug);
  });

  test('a lesson page asks a guest to register', async () => {
    const { lesson } = await makeTree();
    const res = await api().get(`/api/lessons/${lesson._id}`);
    expect(res.status).toBe(401);
    expect(res.body.error.message).toContain('سجّل حسابك');
    expect(res.body.error.details.code).toBe('login-required');
  });

  test('a quiz is closed to a guest', async () => {
    const { subject } = await makeTree();
    const question = await makeQuestion(subject, { type: 'mcq', text: 'سؤال', options: ['أ', 'ب'], correctIndex: 0 });
    const quiz = await makeQuiz(subject, [question], { kind: 'quiz' });
    const res = await asGuest(api().get(`/api/quizzes/${quiz._id}`));
    expect(res.status).toBe(401);
    const start = await asGuest(api().post(`/api/quizzes/${quiz._id}/start`));
    expect(start.status).toBe(401);
  });
});

describe('The free trial exam is open to guests', () => {
  test('a guest starts it, answers it and sees the score', async () => {
    const { quiz, mcq, tf } = await trialExam();

    const page = await asGuest(api().get(`/api/quizzes/${quiz._id}`));
    expect(page.status).toBe(200);
    expect(page.body.quiz.kind).toBe('exam');
    expect(page.body.questionCount).toBe(2);
    expect(page.body.questions).toEqual([]);

    const started = await asGuest(api().post(`/api/quizzes/${quiz._id}/start`));
    expect(started.status).toBe(201);
    expect(started.body.questions).toHaveLength(2);
    const attemptId = started.body.attempt._id;

    const submitted = await asGuest(api().post(`/api/attempts/${attemptId}/submit`).send({
      answers: [
        { questionId: String(mcq._id), value: '0' },
        { questionId: String(tf._id), value: 'false' },
      ],
    }));
    expect(submitted.status).toBe(200);
    expect(submitted.body.attempt.percent).toBe(100);

    const result = await asGuest(api().get(`/api/attempts/${attemptId}`));
    expect(result.status).toBe(200);
    expect(result.body.attempt.percent).toBe(100);
    expect(result.body.review).toHaveLength(2);
  });

  test('the guest key is what resumes the same attempt', async () => {
    const { quiz } = await trialExam();
    const first = await asGuest(api().post(`/api/quizzes/${quiz._id}/start`));
    const second = await asGuest(api().post(`/api/quizzes/${quiz._id}/start`));
    expect(second.body.attempt._id).toBe(first.body.attempt._id);

    const other = await api().post(`/api/quizzes/${quiz._id}/start`).set('X-Guest-Key', 'another-guest-key-999');
    expect(other.body.attempt._id).not.toBe(first.body.attempt._id);
    expect(await Attempt.countDocuments({ quiz: quiz._id })).toBe(2);
  });

  test('a guest cannot read or submit someone else attempt', async () => {
    const { quiz, mcq } = await trialExam();
    const started = await asGuest(api().post(`/api/quizzes/${quiz._id}/start`));
    const attemptId = started.body.attempt._id;

    const stranger = await api().get(`/api/attempts/${attemptId}`).set('X-Guest-Key', 'stranger-key-123456');
    expect(stranger.status).toBe(403);

    const strangerSubmit = await api()
      .post(`/api/attempts/${attemptId}/submit`)
      .set('X-Guest-Key', 'stranger-key-123456')
      .send({ answers: [{ questionId: String(mcq._id), value: '0' }] });
    expect(strangerSubmit.status).toBe(403);

    const noKey = await api().get(`/api/attempts/${attemptId}`);
    expect(noKey.status).toBe(403);
  });

  test('a guest exam keeps the strict rules: no questions before the start, no abandoning', async () => {
    const { quiz } = await trialExam();
    const started = await asGuest(api().post(`/api/quizzes/${quiz._id}/start`));
    const abandon = await asGuest(api().delete(`/api/attempts/${started.body.attempt._id}`));
    expect(abandon.status).toBe(400);
    expect(abandon.body.error.message).toContain('الامتحان مش بيتلغي');
  });

  test('guest attempts never reach the teacher results or a student list', async () => {
    const { quiz, mcq } = await trialExam();
    const started = await asGuest(api().post(`/api/quizzes/${quiz._id}/start`));
    await asGuest(api().post(`/api/attempts/${started.body.attempt._id}/submit`).send({
      answers: [{ questionId: String(mcq._id), value: '0' }],
    }));

    const admin = await makeAdmin();
    const results = await api().get(`/api/admin/quizzes/${quiz._id}/results`).set('Authorization', `Bearer ${admin.token}`);
    expect(results.status).toBe(200);
    expect(results.body.items).toEqual([]);
    expect(results.body.average).toBeNull();

    const student = await makeUser({ email: 'guestdata@test.dev' });
    const mine = await api().get('/api/attempts').set('Authorization', `Bearer ${student.token}`);
    expect(mine.body.items).toEqual([]);
    const dashboard = await api().get('/api/me/dashboard').set('Authorization', `Bearer ${student.token}`);
    expect(dashboard.body.recentAttempts).toEqual([]);
  });

  test('the trial exam is its own card and stays out of the grade listings', async () => {
    const { subject, quiz } = await trialExam();
    const res = await api().get('/api/catalog');
    const card = res.body.trialExams.find((row) => String(row.id) === String(quiz._id));
    expect(card).toBeTruthy();
    expect(card.questionCount).toBe(2);

    const page = await api().get(`/api/subjects/${subject.slug}`);
    const listed = [
      ...page.body.standaloneQuizzes,
      ...page.body.units.flatMap((unit) => unit.sections.flatMap((section) => section.quizzes)),
    ];
    expect(listed.map((row) => String(row.id))).not.toContain(String(quiz._id));
  });
});

describe('A student sees their own grade only', () => {
  test('the catalog is filtered to their grade', async () => {
    const { grade, subject } = await makeTree();
    const other = await otherGradeTree();
    const student = await makeUser({ email: 'grade1@test.dev', grade: grade._id });

    const res = await api().get('/api/catalog').set('Authorization', `Bearer ${student.token}`);
    expect(res.status).toBe(200);
    expect(res.body.grades.map((row) => row.slug)).toEqual([grade.slug]);
    expect(res.body.grades[0].subjects.map((row) => row.slug)).toContain(subject.slug);
    expect(res.body.grades.map((row) => row.slug)).not.toContain(other.grade.slug);
  });

  test('another grade page is refused with the way back', async () => {
    const { grade } = await makeTree();
    const other = await otherGradeTree();
    const student = await makeUser({ email: 'grade2@test.dev', grade: grade._id });

    const res = await api().get(`/api/grades/${other.grade.slug}`).set('Authorization', `Bearer ${student.token}`);
    expect(res.status).toBe(403);
    expect(res.body.error.details.code).toBe('grade-mismatch');
    expect(res.body.error.details.slug).toBe(grade.slug);
  });

  test('another grade subject, lesson and quiz are refused', async () => {
    const { grade } = await makeTree();
    const other = await otherGradeTree();
    const student = await makeUser({ email: 'grade3@test.dev', grade: grade._id });

    const subject = await api().get(`/api/subjects/${other.subject.slug}`).set('Authorization', `Bearer ${student.token}`);
    expect(subject.status).toBe(403);
    expect(subject.body.error.message).toContain('مش لصفك');

    const lesson = await api().get(`/api/lessons/${other.lesson._id}`).set('Authorization', `Bearer ${student.token}`);
    expect(lesson.status).toBe(403);

    const quiz = await api().get(`/api/quizzes/${other.quiz._id}`).set('Authorization', `Bearer ${student.token}`);
    expect(quiz.status).toBe(403);

    const start = await api().post(`/api/quizzes/${other.quiz._id}/start`).set('Authorization', `Bearer ${student.token}`);
    expect(start.status).toBe(403);
  });

  test('their own grade stays open', async () => {
    const { grade, lesson, subject } = await makeTree();
    const student = await makeUser({ email: 'grade4@test.dev', grade: grade._id });
    const lessonRes = await api().get(`/api/lessons/${lesson._id}`).set('Authorization', `Bearer ${student.token}`);
    expect(lessonRes.status).toBe(200);
    const subjectRes = await api().get(`/api/subjects/${subject.slug}`).set('Authorization', `Bearer ${student.token}`);
    expect(subjectRes.status).toBe(200);
  });

  test('the free trial exam stays open to a student from any grade', async () => {
    const { quiz } = await trialExam();
    // a grade of its own, with no content of this exam's grade
    const otherGrade = await makeGrade('prep-1');
    const student = await makeUser({ email: 'grade5@test.dev', grade: otherGrade._id });
    const res = await api().get(`/api/quizzes/${quiz._id}`).set('Authorization', `Bearer ${student.token}`);
    expect(res.status).toBe(200);
    expect(res.body.questionCount).toBe(2);
  });

  test('the account can change the grade, and the new grade opens', async () => {
    const { grade, subject: ownSubject } = await makeTree();
    const other = await otherGradeTree();
    const student = await makeUser({ email: 'grade6@test.dev', grade: grade._id });

    const list = await api().get('/api/grades?scope=picker').set('Authorization', `Bearer ${student.token}`);
    expect(list.status).toBe(200);
    expect(list.body.grades.map((row) => row.slug)).toContain(other.grade.slug);
    // the plain list stays on the student's own grade
    const own = await api().get('/api/grades').set('Authorization', `Bearer ${student.token}`);
    expect(own.body.grades.map((row) => row.slug)).toEqual([grade.slug]);

    const blocked = await api().get(`/api/subjects/${other.subject.slug}`).set('Authorization', `Bearer ${student.token}`);
    expect(blocked.status).toBe(403);

    const changed = await api()
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${student.token}`)
      .send({ gradeSlug: other.grade.slug });
    expect(changed.status).toBe(200);
    expect(String(changed.body.user.grade)).toBe(String(other.grade._id));

    const opened = await api().get(`/api/subjects/${other.subject.slug}`).set('Authorization', `Bearer ${student.token}`);
    expect(opened.status).toBe(200);
    const oldGrade = await api().get(`/api/subjects/${ownSubject.slug}`).set('Authorization', `Bearer ${student.token}`);
    expect(oldGrade.status).toBe(403);
  });

  test('a student with no grade sees nothing and is asked to pick one', async () => {
    const { subject } = await makeTree();
    const student = await makeUser({ email: 'grade7@test.dev', grade: null });
    const res = await api().get('/api/catalog').set('Authorization', `Bearer ${student.token}`);
    expect(res.body.grades).toEqual([]);
    const page = await api().get(`/api/subjects/${subject.slug}`).set('Authorization', `Bearer ${student.token}`);
    expect(page.status).toBe(403);
  });
});

describe('The teacher keeps everything', () => {
  test('an admin opens any grade, subject, lesson and quiz', async () => {
    const { grade } = await makeTree();
    const other = await otherGradeTree();
    const admin = await makeAdmin();

    const catalog = await api().get('/api/catalog').set('Authorization', `Bearer ${admin.token}`);
    expect(catalog.body.grades.map((row) => row.slug)).toContain(grade.slug);
    expect(catalog.body.grades.map((row) => row.slug)).toContain(other.grade.slug);

    expect((await api().get(`/api/grades/${other.grade.slug}`).set('Authorization', `Bearer ${admin.token}`)).status).toBe(200);
    expect((await api().get(`/api/subjects/${other.subject.slug}`).set('Authorization', `Bearer ${admin.token}`)).status).toBe(200);
    expect((await api().get(`/api/lessons/${other.lesson._id}`).set('Authorization', `Bearer ${admin.token}`)).status).toBe(200);
    expect((await api().get(`/api/quizzes/${other.quiz._id}`).set('Authorization', `Bearer ${admin.token}`)).status).toBe(200);
  });
});
