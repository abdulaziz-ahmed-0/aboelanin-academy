const { api, makeUser, makeAdmin, makeTree, makeQuestion, makeQuiz } = require('./helpers');
const Lesson = require('../src/models/Lesson');
const LessonProgress = require('../src/models/LessonProgress');

async function noVideoLesson(subject, extra = {}) {
  return Lesson.create({
    subject: subject._id,
    title: 'درس من غير فيديو',
    description: 'مذكرة وكويز',
    videoPending: true,
    isPublished: true,
    ...extra,
  });
}

describe('Finishing a lesson', () => {
  test('a lesson with no video is completed by the student marking it done', async () => {
    const { subject } = await makeTree();
    const lesson = await noVideoLesson(subject);
    const student = await makeUser({ email: 'done@test.dev' });

    const res = await api()
      .put(`/api/lessons/${lesson._id}/progress`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ completed: true });
    expect(res.status).toBe(200);
    expect(res.body.progress.completed).toBe(true);
    // no false claim of watching anything
    expect(res.body.progress.watchedPercent).toBe(0);

    const detail = await api().get(`/api/lessons/${lesson._id}`).set('Authorization', `Bearer ${student.token}`);
    expect(detail.body.lesson.canMarkComplete).toBe(true);
    expect(detail.body.progress.completed).toBe(true);
  });

  test('a lesson with a video cannot be completed by the button', async () => {
    const { subject } = await makeTree();
    const lesson = await Lesson.create({
      subject: subject._id,
      title: 'درس بفيديو',
      youtubeUrl: 'https://www.youtube.com/watch?v=aircAruvnKk',
      youtubeId: 'aircAruvnKk',
      isPublished: true,
    });
    const student = await makeUser({ email: 'video@test.dev' });

    const res = await api()
      .put(`/api/lessons/${lesson._id}/progress`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ watchedPercent: 10, completed: true });
    expect(res.status).toBe(200);
    expect(res.body.progress.completed).toBe(false);

    const later = await api()
      .put(`/api/lessons/${lesson._id}/progress`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ watchedPercent: 95 });
    expect(later.body.progress.completed).toBe(true);
  });

  test('passing the lesson quiz completes a lesson with no video on its own', async () => {
    const { subject } = await makeTree();
    const lesson = await noVideoLesson(subject);
    const question = await makeQuestion(subject, { type: 'mcq', text: 'سؤال الدرس', options: ['أ', 'ب'], correctIndex: 0 });
    const quiz = await makeQuiz(subject, [question], { lesson: lesson._id });
    const student = await makeUser({ email: 'quizpass@test.dev' });

    const started = await api().post(`/api/quizzes/${quiz._id}/start`).set('Authorization', `Bearer ${student.token}`);
    const submitted = await api()
      .post(`/api/attempts/${started.body.attempt._id}/submit`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ answers: [{ questionId: String(question._id), value: '0' }] });
    expect(submitted.body.attempt.percent).toBe(100);

    const row = await LessonProgress.findOne({ user: student.user._id, lesson: lesson._id });
    expect(row).toBeTruthy();
    expect(row.completed).toBe(true);
  });

  test('failing the lesson quiz does not complete it', async () => {
    const { subject } = await makeTree();
    const lesson = await noVideoLesson(subject);
    const question = await makeQuestion(subject, { type: 'mcq', text: 'سؤال الدرس', options: ['أ', 'ب'], correctIndex: 0 });
    const quiz = await makeQuiz(subject, [question], { lesson: lesson._id });
    const student = await makeUser({ email: 'quizfail@test.dev' });

    const started = await api().post(`/api/quizzes/${quiz._id}/start`).set('Authorization', `Bearer ${student.token}`);
    await api()
      .post(`/api/attempts/${started.body.attempt._id}/submit`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ answers: [{ questionId: String(question._id), value: '1' }] });

    const row = await LessonProgress.findOne({ user: student.user._id, lesson: lesson._id });
    expect(row ? row.completed : false).toBe(false);
  });

  test('a completed no-video lesson counts in the subject progress and the dashboard', async () => {
    const { subject, grade } = await makeTree();
    const lesson = await noVideoLesson(subject);
    const student = await makeUser({ email: 'percent@test.dev', grade: grade._id });
    await api()
      .put(`/api/lessons/${lesson._id}/progress`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ completed: true });

    const dashboard = await api().get('/api/me/dashboard').set('Authorization', `Bearer ${student.token}`);
    expect(dashboard.status).toBe(200);
    const subjectRow = dashboard.body.subjects.find((row) => String(row.id) === String(subject._id));
    expect(subjectRow).toBeTruthy();
    expect(subjectRow.completedCount).toBe(1);
    expect(subjectRow.percent).toBeGreaterThan(0);
  });
});
