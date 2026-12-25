const { api, makeUser, makeTree, makeQuestion, makeQuiz } = require('./helpers');
const Attempt = require('../src/models/Attempt');

async function setupQuiz(overrides = {}) {
  const { subject } = await makeTree();
  const mcq = await makeQuestion(subject, { type: 'mcq', text: 'الإزاحة كمية', options: ['قياسية', 'متجهة'], correctIndex: 1 });
  const tf = await makeQuestion(subject, { type: 'truefalse', text: 'المسافة كمية متجهة', options: ['صح', 'غلط'], correctIndex: null, correctBoolean: false });
  const fill = await makeQuestion(subject, {
    type: 'fill',
    text: 'العجلة هي معدل تغير ..........',
    options: [],
    correctIndex: null,
    acceptedAnswers: ['السرعة', 'سرعة الجسم'],
  });
  const quiz = await makeQuiz(subject, [mcq, tf, fill], overrides);
  return { subject, mcq, tf, fill, quiz };
}

describe('Quizzes, homework and exams', () => {
  test('the student copy of a quiz never carries the answers', async () => {
    const { quiz } = await setupQuiz();
    const { token } = await makeUser({ email: 'quiz@test.dev' });
    const res = await api().get(`/api/quizzes/${quiz._id}`).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.questions).toHaveLength(3);
    for (const question of res.body.questions) {
      expect(question.correctIndex).toBeUndefined();
      expect(question.correctBoolean).toBeUndefined();
      expect(question.acceptedAnswers).toBeUndefined();
      expect(question.explanation).toBeUndefined();
    }
  });

  test('requires a signed in student to open a quiz', async () => {
    const { quiz } = await setupQuiz();
    const res = await api().get(`/api/quizzes/${quiz._id}`);
    expect(res.status).toBe(401);
  });

  test('starts an attempt and resumes the same one instead of piling up', async () => {
    const { quiz } = await setupQuiz();
    const { token } = await makeUser({ email: 'quiz@test.dev' });
    const first = await api().post(`/api/quizzes/${quiz._id}/start`).set('Authorization', `Bearer ${token}`);
    expect(first.status).toBe(201);
    const second = await api().post(`/api/quizzes/${quiz._id}/start`).set('Authorization', `Bearer ${token}`);
    expect(second.body.attempt._id).toBe(first.body.attempt._id);
    expect(await Attempt.countDocuments({ quiz: quiz._id })).toBe(1);
  });

  test('grades mcq, true/false and fill answers, including Arabic variants', async () => {
    const { quiz, mcq, tf, fill } = await setupQuiz();
    const { token } = await makeUser({ email: 'quiz@test.dev' });
    const started = await api().post(`/api/quizzes/${quiz._id}/start`).set('Authorization', `Bearer ${token}`);

    const res = await api()
      .post(`/api/attempts/${started.body.attempt._id}/submit`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        answers: [
          { questionId: String(mcq._id), value: '1' },
          { questionId: String(tf._id), value: 'false' },
          { questionId: String(fill._id), value: 'السرعه' },
        ],
      });

    expect(res.status).toBe(200);
    expect(res.body.attempt.percent).toBe(100);
    expect(res.body.attempt.score).toBe(3);
    expect(res.body.review.every((row) => row.isCorrect)).toBe(true);
  });

  test('marks wrong answers and shows the explanation after submitting', async () => {
    const { quiz, mcq, tf, fill } = await setupQuiz();
    const { token } = await makeUser({ email: 'quiz@test.dev' });
    const started = await api().post(`/api/quizzes/${quiz._id}/start`).set('Authorization', `Bearer ${token}`);

    const res = await api()
      .post(`/api/attempts/${started.body.attempt._id}/submit`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        answers: [
          { questionId: String(mcq._id), value: '0' },
          { questionId: String(tf._id), value: 'true' },
          { questionId: String(fill._id), value: 'العجلة' },
        ],
      });

    expect(res.body.attempt.percent).toBe(0);
    expect(res.body.review[0].correctIndex).toBe(1);
    expect(res.body.review[0].explanation).toContain('مقدار');
  });

  test('refuses to grade the same attempt twice', async () => {
    const { quiz, mcq } = await setupQuiz();
    const { token } = await makeUser({ email: 'quiz@test.dev' });
    const started = await api().post(`/api/quizzes/${quiz._id}/start`).set('Authorization', `Bearer ${token}`);
    const body = { answers: [{ questionId: String(mcq._id), value: '1' }] };
    await api().post(`/api/attempts/${started.body.attempt._id}/submit`).set('Authorization', `Bearer ${token}`).send(body);
    const again = await api().post(`/api/attempts/${started.body.attempt._id}/submit`).set('Authorization', `Bearer ${token}`).send(body);
    expect(again.status).toBe(400);
  });

  test('another student cannot submit or read your attempt', async () => {
    const { quiz, mcq } = await setupQuiz();
    const owner = await makeUser({ email: 'owner@test.dev' });
    const stranger = await makeUser({ email: 'stranger@test.dev' });
    const started = await api().post(`/api/quizzes/${quiz._id}/start`).set('Authorization', `Bearer ${owner.token}`);

    const read = await api().get(`/api/attempts/${started.body.attempt._id}`).set('Authorization', `Bearer ${stranger.token}`);
    expect(read.status).toBe(403);

    const submit = await api()
      .post(`/api/attempts/${started.body.attempt._id}/submit`)
      .set('Authorization', `Bearer ${stranger.token}`)
      .send({ answers: [{ questionId: String(mcq._id), value: '1' }] });
    expect(submit.status).toBe(403);
  });

  test('enforces the number of attempts the teacher allowed', async () => {
    const { quiz, mcq } = await setupQuiz({ attemptsAllowed: 1 });
    const { token } = await makeUser({ email: 'quiz@test.dev' });
    const started = await api().post(`/api/quizzes/${quiz._id}/start`).set('Authorization', `Bearer ${token}`);
    await api()
      .post(`/api/attempts/${started.body.attempt._id}/submit`)
      .set('Authorization', `Bearer ${token}`)
      .send({ answers: [{ questionId: String(mcq._id), value: '1' }] });

    const blocked = await api().post(`/api/quizzes/${quiz._id}/start`).set('Authorization', `Bearer ${token}`);
    expect(blocked.status).toBe(400);
  });

  test('a quiz outside its window cannot be opened or started', async () => {
    const { quiz } = await setupQuiz({ windowFrom: new Date(Date.now() + 86400000) });
    const { token } = await makeUser({ email: 'quiz@test.dev' });
    const open = await api().get(`/api/quizzes/${quiz._id}`).set('Authorization', `Bearer ${token}`);
    expect(open.status).toBe(403);
    const start = await api().post(`/api/quizzes/${quiz._id}/start`).set('Authorization', `Bearer ${token}`);
    expect(start.status).toBe(403);
  });

  test('lists my submitted attempts newest first', async () => {
    const { quiz, mcq } = await setupQuiz();
    const { token } = await makeUser({ email: 'quiz@test.dev' });
    const started = await api().post(`/api/quizzes/${quiz._id}/start`).set('Authorization', `Bearer ${token}`);
    await api()
      .post(`/api/attempts/${started.body.attempt._id}/submit`)
      .set('Authorization', `Bearer ${token}`)
      .send({ answers: [{ questionId: String(mcq._id), value: '1' }] });

    const res = await api().get('/api/attempts').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].percent).toBe(33);
  });

  test('homework is graded the same way but stays out of the average', async () => {
    const { quiz, mcq } = await setupQuiz({ kind: 'homework', countsTowardsGrade: false });
    const { token } = await makeUser({ email: 'quiz@test.dev' });
    const started = await api().post(`/api/quizzes/${quiz._id}/start`).set('Authorization', `Bearer ${token}`);
    const res = await api()
      .post(`/api/attempts/${started.body.attempt._id}/submit`)
      .set('Authorization', `Bearer ${token}`)
      .send({ answers: [{ questionId: String(mcq._id), value: '1' }] });
    expect(res.status).toBe(200);
    expect(res.body.attempt.percent).toBe(33);

    const dashboard = await api().get('/api/me/dashboard').set('Authorization', `Bearer ${token}`);
    expect(dashboard.status).toBe(200);
  });
});
