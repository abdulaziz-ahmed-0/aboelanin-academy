const { api, makeUser, makeAdmin, makeGrade, makeSubject, makeTree, makeQuestion, makeQuiz } = require('./helpers');
const Quiz = require('../src/models/Quiz');
const Lesson = require('../src/models/Lesson');
const Question = require('../src/models/Question');

describe('Teacher area and access control', () => {
  test('anonymous and student traffic never reaches the teacher area', async () => {
    const student = await makeUser({ email: 'student@test.dev' });
    const routes = [
      ['get', '/api/admin/stats'],
      ['get', '/api/admin/students'],
      ['get', '/api/admin/lessons'],
      ['post', '/api/admin/lessons'],
      ['delete', '/api/admin/questions/507f1f77bcf86cd799439011'],
    ];
    for (const [method, path] of routes) {
      const anonymous = await api()[method](path).send({});
      expect(anonymous.status).toBe(401);
      const asStudent = await api()[method](path).set('Authorization', `Bearer ${student.token}`).send({});
      expect(asStudent.status).toBe(403);
    }
  });

  test('the teacher creates a lesson and the youtube link is parsed into an embed id', async () => {
    const { subject } = await makeTree();
    const admin = await makeAdmin();
    const res = await api()
      .post('/api/admin/lessons')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        title: 'معادلات الحركة',
        description: 'شرح المعادلات الثلاث',
        subject: String(subject._id),
        youtubeUrl: 'https://youtu.be/kqRZv302PN4?t=30',
        durationMinutes: 38,
      });
    expect(res.status).toBe(201);
    expect(res.body.item.youtubeId).toBe('kqRZv302PN4');
    expect(res.body.item.embedUrl).toContain('kqRZv302PN4');
  });

  test('a lesson without a title is rejected', async () => {
    const { subject } = await makeTree();
    const admin = await makeAdmin();
    const res = await api().post('/api/admin/lessons').set('Authorization', `Bearer ${admin.token}`).send({ subject: String(subject._id) });
    expect(res.status).toBe(422);
  });

  test('the teacher edits and deletes a lesson, and the storefront follows', async () => {
    const { lesson } = await makeTree();
    const admin = await makeAdmin();

    const updated = await api()
      .patch(`/api/admin/lessons/${lesson._id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ title: 'عنوان معدّل', youtubeUrl: 'https://www.youtube.com/watch?v=lwzhVTOJMIA' });
    expect(updated.status).toBe(200);
    expect(updated.body.item.title).toBe('عنوان معدّل');
    expect(updated.body.item.youtubeId).toBe('lwzhVTOJMIA');

    const removed = await api().delete(`/api/admin/lessons/${lesson._id}`).set('Authorization', `Bearer ${admin.token}`);
    expect(removed.status).toBe(200);
    expect(await Lesson.findById(lesson._id)).toBeNull();
  });

  test('a multiple choice question needs options and one correct answer', async () => {
    const { subject } = await makeTree();
    const admin = await makeAdmin();
    const missingOptions = await api()
      .post('/api/admin/questions')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ text: 'سؤال بدون اختيارات', type: 'mcq', subject: String(subject._id) });
    expect(missingOptions.status).toBe(422);

    const ok = await api()
      .post('/api/admin/questions')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        text: 'وحدة قياس السرعة',
        type: 'mcq',
        subject: String(subject._id),
        options: ['متر', 'متر/ثانية'],
        correctIndex: 1,
        explanation: 'السرعة = المسافة ÷ الزمن',
      });
    expect(ok.status).toBe(201);
  });

  test('a fill question keeps every accepted answer', async () => {
    const { subject } = await makeTree();
    const admin = await makeAdmin();
    const res = await api()
      .post('/api/admin/questions')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        text: 'أول عضو في الألكانات',
        type: 'fill',
        subject: String(subject._id),
        acceptedAnswers: 'الميثان, ميثان, methane',
      });
    expect(res.status).toBe(201);
    expect(res.body.item.acceptedAnswers).toEqual(['الميثان', 'ميثان', 'methane']);
  });

  test('a true/false question is forced to صح and غلط', async () => {
    const { subject } = await makeTree();
    const admin = await makeAdmin();
    const res = await api()
      .post('/api/admin/questions')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ text: 'الإزاحة كمية متجهة', type: 'truefalse', subject: String(subject._id), correctBoolean: true });
    expect(res.status).toBe(201);
    expect(res.body.item.options).toEqual(['صح', 'غلط']);
  });

  test('the teacher builds a quiz from the bank and sees the results', async () => {
    const { subject } = await makeTree();
    const admin = await makeAdmin();
    const question = await makeQuestion(subject);

    const created = await api()
      .post('/api/admin/quizzes')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        title: 'كويز الفصل الأول',
        kind: 'quiz',
        subject: String(subject._id),
        questions: [{ question: String(question._id), points: 2 }],
        durationMinutes: 12,
        solutionVideoUrl: 'https://www.youtube.com/watch?v=kqRZv302PN4',
      });
    expect(created.status).toBe(201);
    expect(created.body.item.questions).toHaveLength(1);
    expect(created.body.item.solutionVideoId).toBe('kqRZv302PN4');

    const student = await makeUser({ email: 'quiz@test.dev' });
    const started = await api().post(`/api/quizzes/${created.body.item._id}/start`).set('Authorization', `Bearer ${student.token}`);
    await api()
      .post(`/api/attempts/${started.body.attempt._id}/submit`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ answers: [{ questionId: String(question._id), value: '1' }] });

    const results = await api().get(`/api/admin/quizzes/${created.body.item._id}/results`).set('Authorization', `Bearer ${admin.token}`);
    expect(results.status).toBe(200);
    expect(results.body.average).toBe(100);
    expect(results.body.items).toHaveLength(1);
    expect(results.body.items[0].student).toBe('طالب تجريبي');
  });

  test('deleting a question pulls it out of every quiz', async () => {
    const { subject } = await makeTree();
    const admin = await makeAdmin();
    const question = await makeQuestion(subject);
    const quiz = await makeQuiz(subject, [question]);

    const res = await api().delete(`/api/admin/questions/${question._id}`).set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(200);

    const after = await Quiz.findById(quiz._id);
    expect(after.questions).toHaveLength(0);
    expect(await Question.findById(question._id)).toBeNull();
  });

  test('the dashboard reports the hardest questions', async () => {
    const { subject } = await makeTree();
    const admin = await makeAdmin();
    await makeQuestion(subject, { timesAnswered: 10, timesCorrect: 3 });

    const res = await api().get('/api/admin/stats').set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(200);
    expect(res.body.hardestQuestions[0].percentCorrect).toBe(30);
    expect(res.body).toHaveProperty('students');
    expect(res.body).toHaveProperty('averageScore');
  });

  test('the teacher can list students with their progress', async () => {
    const admin = await makeAdmin();
    await makeUser({ email: 'student@test.dev', name: 'مريم أحمد' });
    const res = await api().get('/api/admin/students').set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(200);
    expect(res.body.items[0]).toMatchObject({ name: 'مريم أحمد' });
    expect(res.body.items[0]).toHaveProperty('completedLessons');
    expect(res.body.items[0]).toHaveProperty('averageScore');
  });

  test('deactivating a student blocks their login', async () => {
    const admin = await makeAdmin();
    const student = await makeUser({ email: 'student@test.dev' });
    await api().patch(`/api/admin/students/${student.user._id}`).set('Authorization', `Bearer ${admin.token}`).send({ isActive: false });
    const login = await api().post('/api/auth/login').send({ email: 'student@test.dev', password: 'Password123' });
    expect(login.status).toBe(401);
  });
});

describe('Lesson control page', () => {
  test('the editor call returns the lesson with its place, its quizzes and the solution video', async () => {
    const { lesson, subject, unit, section } = await makeTree();
    const admin = await makeAdmin();
    const question = await makeQuestion(subject);
    await makeQuiz(subject, [question], {
      title: 'كويز على الدرس',
      lesson: lesson._id,
      section: section._id,
      solutionVideoId: 'kqRZv302PN4',
    });

    const res = await api().get(`/api/admin/lessons/${lesson._id}/editor`).set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(200);
    expect(res.body.lesson.title).toBe(lesson.title);
    expect(res.body.subject.title).toBe(subject.title);
    expect(res.body.unit.title).toBe(unit.title);
    expect(res.body.section.kind).toBe('week');
    expect(res.body.quizzes).toHaveLength(1);
    expect(res.body.quizzes[0]).toMatchObject({ title: 'كويز على الدرس', questionCount: 1, solutionVideoId: 'kqRZv302PN4' });
    expect(res.body.position).toEqual({ index: 1, total: 1 });
  });

  test('extra images and links are stored with the lesson and come back in order', async () => {
    const { lesson } = await makeTree();
    const admin = await makeAdmin();

    const res = await api()
      .patch(`/api/admin/lessons/${lesson._id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        resources: [
          { label: 'ملخص الدرس', url: 'https://example.com/summary.pdf', type: 'pdf' },
          { label: 'رسمة توضيحية', url: 'https://example.com/diagram.png', type: 'image' },
          { label: '', url: '  ' },
        ],
      });
    expect(res.status).toBe(200);
    expect(res.body.item.resources).toHaveLength(2);
    expect(res.body.item.resources[1]).toMatchObject({ type: 'image', label: 'رسمة توضيحية' });
  });

  test('search finds a lesson by title and grade filtering narrows to the grade subjects', async () => {
    const { grade, subject, lesson } = await makeTree();
    const otherGrade = await makeGrade('prep-3');
    const otherSubject = await makeSubject(otherGrade, { title: 'العلوم' });
    await Lesson.create({ subject: otherSubject._id, title: 'درس في صف تاني', youtubeId: 'kqRZv302PN4', order: 0 });
    const admin = await makeAdmin();

    const search = await api().get('/api/admin/lessons?q=الموقع').set('Authorization', `Bearer ${admin.token}`);
    expect(search.status).toBe(200);
    expect(search.body.items.map((item) => item.title)).toEqual([lesson.title]);

    const byGrade = await api().get(`/api/admin/lessons?grade=${grade._id}`).set('Authorization', `Bearer ${admin.token}`);
    expect(byGrade.body.items.every((item) => String(item.subject._id || item.subject) === String(subject._id))).toBe(true);

    const otherByGrade = await api().get(`/api/admin/lessons?grade=${otherGrade._id}`).set('Authorization', `Bearer ${admin.token}`);
    expect(otherByGrade.body.items).toHaveLength(1);
  });

  test('dragging lessons into a new order is saved and the storefront follows it', async () => {
    const { subject, section } = await makeTree();
    const admin = await makeAdmin();
    await Lesson.create({ subject: subject._id, section: section._id, title: 'الدرس التاني', order: 1 });
    const third = await Lesson.create({ subject: subject._id, section: section._id, title: 'الدرس التالت', order: 2 });

    const all = await Lesson.find({ subject: subject._id }).sort({ order: 1 });
    const reversed = [...all].reverse().map((item) => String(item._id));

    const res = await api()
      .patch('/api/admin/lessons/reorder')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ orderedIds: reversed, subject: String(subject._id) });
    expect(res.status).toBe(200);
    expect(res.body.items.map((item) => item.title)).toEqual(['الدرس التالت', 'الدرس التاني', 'الموقع والإزاحة']);

    const page = await api().get(`/api/subjects/${subject.slug}`);
    const titles = page.body.units[0].sections[0].lessons.map((item) => item.title);
    expect(titles).toEqual(['الدرس التالت', 'الدرس التاني', 'الموقع والإزاحة']);
    const reloaded = await Lesson.findById(third._id);
    expect(reloaded.order).toBe(0);
  });

  test('reorder refuses an empty list and an anonymous caller', async () => {
    const { subject } = await makeTree();
    const admin = await makeAdmin();
    const empty = await api()
      .patch('/api/admin/lessons/reorder')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ orderedIds: [], subject: String(subject._id) });
    expect(empty.status).toBe(400);

    const anonymous = await api().patch('/api/admin/lessons/reorder').send({ orderedIds: ['507f1f77bcf86cd799439011'], subject: String(subject._id) });
    expect(anonymous.status).toBe(401);
  });
});

describe('Students and results pages', () => {
  const Attempt = require('../src/models/Attempt');
  const LessonProgress = require('../src/models/LessonProgress');

  test('the students list carries completed lessons, attempts and the average score', async () => {
    const { subject, lesson } = await makeTree();
    const admin = await makeAdmin();
    const student = await makeUser({ email: 'maryam@test.dev', name: 'مريم أحمد' });
    const other = await makeUser({ email: 'youssef@test.dev', name: 'يوسف سامي' });
    await LessonProgress.create({ user: student.user._id, lesson: lesson._id, completed: true, percent: 100 });
    const question = await makeQuestion(subject);
    const quiz = await makeQuiz(subject, [question]);
    await Attempt.create({ user: student.user._id, quiz: quiz._id, subject: subject._id, status: 'submitted', percent: 80, score: 4, totalPoints: 5, submittedAt: new Date() });

    const res = await api().get('/api/admin/students').set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(200);
    const maryam = res.body.items.find((row) => row.email === 'maryam@test.dev');
    const youssef = res.body.items.find((row) => row.email === 'youssef@test.dev');
    expect(maryam).toMatchObject({ completedLessons: 1, attempts: 1, averageScore: 80, isActive: true });
    expect(youssef).toMatchObject({ completedLessons: 0, attempts: 0, averageScore: null });
  });

  test('search treats a regex character as text instead of a pattern', async () => {
    const admin = await makeAdmin();
    await makeUser({ email: 'student@test.dev', name: 'طالب تجريبي' });
    const res = await api().get('/api/admin/students?q=.*').set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(0);
  });

  test('closing a student account stops them logging in until it is reopened', async () => {
    const admin = await makeAdmin();
    const student = await makeUser({ email: 'salma@test.dev', password: 'Student123' });
    const closed = await api().patch(`/api/admin/students/${student.user._id}`).set('Authorization', `Bearer ${admin.token}`).send({ isActive: false });
    expect(closed.status).toBe(200);
    expect(closed.body.student.isActive).toBe(false);

    const refused = await api().post('/api/auth/login').send({ email: 'salma@test.dev', password: 'Student123' });
    expect(refused.status).toBe(401);

    await api().patch(`/api/admin/students/${student.user._id}`).set('Authorization', `Bearer ${admin.token}`).send({ isActive: true });
    const allowed = await api().post('/api/auth/login').send({ email: 'salma@test.dev', password: 'Student123' });
    expect(allowed.status).toBe(200);
  });

  test('the quiz results page ranks submitted attempts and reports the average', async () => {
    const { subject } = await makeTree();
    const admin = await makeAdmin();
    const top = await makeUser({ email: 'top@test.dev', name: 'مريم أحمد' });
    const low = await makeUser({ email: 'low@test.dev', name: 'يوسف سامي' });
    const question = await makeQuestion(subject);
    const quiz = await makeQuiz(subject, [question]);
    await Attempt.create({ user: low.user._id, quiz: quiz._id, subject: subject._id, status: 'submitted', percent: 40, score: 2, totalPoints: 5, submittedAt: new Date() });
    await Attempt.create({ user: top.user._id, quiz: quiz._id, subject: subject._id, status: 'submitted', percent: 100, score: 5, totalPoints: 5, submittedAt: new Date() });
    await Attempt.create({ user: top.user._id, quiz: quiz._id, subject: subject._id, status: 'in_progress', percent: 0 });

    const res = await api().get(`/api/admin/quizzes/${quiz._id}/results`).set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(200);
    expect(res.body.average).toBe(70);
    expect(res.body.items.map((row) => row.percent)).toEqual([100, 40]);
    expect(res.body.quiz.questionCount).toBe(1);
  });
});
