const { api, makeUser, makeAdmin, makeTree, makeQuestion, makeQuiz } = require('./helpers');
const Attempt = require('../src/models/Attempt');

describe('Form rules the teacher hits', () => {
  test('a quiz cannot be created without a single question', async () => {
    const { subject } = await makeTree();
    const admin = await makeAdmin();
    const res = await api()
      .post('/api/admin/quizzes')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ title: 'كويز فاضي', kind: 'quiz', subject: String(subject._id), questions: [] });
    expect(res.status).toBe(422);
    expect(JSON.stringify(res.body)).toContain('سؤال');
  });

  test('a quiz with a question is accepted', async () => {
    const { subject } = await makeTree();
    const question = await makeQuestion(subject, { type: 'mcq', text: 'سؤال تجريبي', options: ['أ', 'ب'], correctIndex: 0 });
    const admin = await makeAdmin();
    const res = await api()
      .post('/api/admin/quizzes')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        title: 'كويز صح',
        kind: 'quiz',
        subject: String(subject._id),
        questions: [{ question: String(question._id), points: 1, order: 0 }],
      });
    expect(res.status).toBe(201);
  });

  test('a lesson needs either a video link or an explicit record-it-later', async () => {
    const { subject } = await makeTree();
    const admin = await makeAdmin();
    const withoutVideo = await api()
      .post('/api/admin/lessons')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ title: 'درس من غير فيديو', subject: String(subject._id) });
    expect(withoutVideo.status).toBe(422);
    expect(JSON.stringify(withoutVideo.body)).toContain('هيتسجل بعدين');
  });

  test('a lesson marked video-later is saved and students see the pending flag', async () => {
    const { subject } = await makeTree();
    const admin = await makeAdmin();
    const created = await api()
      .post('/api/admin/lessons')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ title: 'درس الفيديو فيه بعدين', subject: String(subject._id), videoPending: true, isPublished: true });
    expect(created.status).toBe(201);
    expect(created.body.item.videoPending).toBe(true);

    const student = await makeUser({ email: 'pending-video@test.dev' });
    const detail = await api().get(`/api/lessons/${created.body.item._id}`).set('Authorization', `Bearer ${student.token}`);
    expect(detail.status).toBe(200);
    expect(detail.body.lesson.videoPending).toBe(true);
    expect(detail.body.lesson.youtubeId).toBe('');
  });

  test('a lesson with a real link is not marked pending', async () => {
    const { subject } = await makeTree();
    const admin = await makeAdmin();
    const created = await api()
      .post('/api/admin/lessons')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ title: 'درس بفيديو', subject: String(subject._id), youtubeUrl: 'https://www.youtube.com/watch?v=aircAruvnKk' });
    expect(created.status).toBe(201);
    expect(created.body.item.videoPending).toBe(false);
    expect(created.body.item.youtubeId).toBe('aircAruvnKk');
  });
});

describe('Leaving a quiz', () => {
  test('cancelling removes the unfinished attempt and records nothing', async () => {
    const { subject } = await makeTree();
    const question = await makeQuestion(subject, { type: 'mcq', text: 'سؤال', options: ['أ', 'ب'], correctIndex: 0 });
    const quiz = await makeQuiz(subject, [question]);
    const student = await makeUser({ email: 'cancel@test.dev' });
    const started = await api().post(`/api/quizzes/${quiz._id}/start`).set('Authorization', `Bearer ${student.token}`);
    expect(started.status).toBe(201);

    const cancelled = await api()
      .delete(`/api/attempts/${started.body.attempt._id}`)
      .set('Authorization', `Bearer ${student.token}`);
    expect(cancelled.status).toBe(200);
    expect(await Attempt.countDocuments({ quiz: quiz._id, user: student.user._id })).toBe(0);

    const detail = await api().get(`/api/quizzes/${quiz._id}`).set('Authorization', `Bearer ${student.token}`);
    expect(detail.body.openAttempt).toBeNull();
    expect(detail.body.myAttempts).toBe(0);
  });

  test('a submitted attempt cannot be cancelled away', async () => {
    const { subject } = await makeTree();
    const question = await makeQuestion(subject, { type: 'mcq', text: 'سؤال', options: ['أ', 'ب'], correctIndex: 0 });
    const quiz = await makeQuiz(subject, [question]);
    const student = await makeUser({ email: 'cancel2@test.dev' });
    const started = await api().post(`/api/quizzes/${quiz._id}/start`).set('Authorization', `Bearer ${student.token}`);
    await api()
      .post(`/api/attempts/${started.body.attempt._id}/submit`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ answers: [{ questionId: String(question._id), value: '0' }] });
    const res = await api().delete(`/api/attempts/${started.body.attempt._id}`).set('Authorization', `Bearer ${student.token}`);
    expect(res.status).toBe(400);
  });

  test('another student cannot cancel your attempt', async () => {
    const { subject } = await makeTree();
    const question = await makeQuestion(subject, { type: 'mcq', text: 'سؤال', options: ['أ', 'ب'], correctIndex: 0 });
    const quiz = await makeQuiz(subject, [question]);
    const owner = await makeUser({ email: 'owner@test.dev' });
    const other = await makeUser({ email: 'other@test.dev' });
    const started = await api().post(`/api/quizzes/${quiz._id}/start`).set('Authorization', `Bearer ${owner.token}`);
    const res = await api().delete(`/api/attempts/${started.body.attempt._id}`).set('Authorization', `Bearer ${other.token}`);
    expect(res.status).toBe(403);
  });
});
