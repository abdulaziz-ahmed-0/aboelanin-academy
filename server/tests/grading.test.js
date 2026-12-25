const { api, makeUser, makeAdmin, makeTree, makeQuestion, makeQuiz } = require('./helpers');
const Attempt = require('../src/models/Attempt');
const { normalizeAnswer, gradeAnswer } = require('../src/services/quiz.service');

describe('Answer normalisation', () => {
  test('hamza forms, harakat, ta marbuta and alef maqsura do not change the answer', () => {
    expect(normalizeAnswer('المِيثَآن')).toBe(normalizeAnswer('الميثان'));
    expect(normalizeAnswer('مستشفى')).toBe(normalizeAnswer('مستشفي'));
    expect(normalizeAnswer('طاقه')).toBe(normalizeAnswer('طاقة'));
    expect(normalizeAnswer('  الميثان   ')).toBe('الميثان');
  });

  test('Arabic-Indic digits and Latin case are normalised', () => {
    expect(normalizeAnswer('١٢٣')).toBe('123');
    expect(normalizeAnswer('Newton')).toBe(normalizeAnswer('newton'));
  });

  test('a matching fill answer is correct and never pending', () => {
    const question = { type: 'fill', acceptedAnswers: ['الميثان'] };
    expect(gradeAnswer(question, 'الميثأن')).toEqual({ correct: true, pending: false });
    expect(gradeAnswer(question, 'الميثان')).toEqual({ correct: true, pending: false });
  });

  test('a fill answer that matches nothing waits for the teacher instead of counting wrong', () => {
    const question = { type: 'fill', acceptedAnswers: ['الميثان'] };
    expect(gradeAnswer(question, 'الإيثان')).toEqual({ correct: false, pending: true });
  });

  test('choice and true/false are always decided automatically', () => {
    expect(gradeAnswer({ type: 'mcq', correctIndex: 1 }, '0')).toEqual({ correct: false, pending: false });
    expect(gradeAnswer({ type: 'truefalse', correctBoolean: true }, 'true')).toEqual({ correct: true, pending: false });
  });

  test('an empty answer is wrong, not pending', () => {
    expect(gradeAnswer({ type: 'fill', acceptedAnswers: ['x'] }, '')).toEqual({ correct: false, pending: false });
  });
});

describe('Pending review flow', () => {
  async function setup() {
    const { subject } = await makeTree();
    const mcq = await makeQuestion(subject, { type: 'mcq', text: 'الإزاحة كمية', options: ['قياسية', 'متجهة'], correctIndex: 1 });
    const fill = await makeQuestion(subject, {
      type: 'fill',
      text: 'أول مركب في سلسلة الألكانات',
      options: [],
      correctIndex: null,
      acceptedAnswers: ['الميثان'],
    });
    const quiz = await makeQuiz(subject, [mcq, fill]);
    const { token, user } = await makeUser({ email: 'review@test.dev' });
    const admin = await makeAdmin({ email: 'admin-review@test.dev' });
    const started = await api().post(`/api/quizzes/${quiz._id}/start`).set('Authorization', `Bearer ${token}`);
    const submitted = await api()
      .post(`/api/attempts/${started.body.attempt._id}/submit`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        answers: [
          { questionId: String(mcq._id), value: '1' },
          { questionId: String(fill._id), value: 'الإيثان' },
        ],
      });
    return { quiz, mcq, fill, token, user, admin, attemptId: started.body.attempt._id, submitted };
  }

  test('an unmatched fill answer marks the attempt as needing review, not as wrong', async () => {
    const { submitted, attemptId } = await setup();
    expect(submitted.status).toBe(200);
    expect(submitted.body.attempt.needsReview).toBe(true);
    expect(submitted.body.attempt.pendingCount).toBe(1);
    const fillRow = submitted.body.review.find((row) => row.type === 'fill');
    expect(fillRow.pending).toBe(true);
    expect(fillRow.isCorrect).toBe(false);

    const stored = await Attempt.findById(attemptId);
    expect(stored.needsReview).toBe(true);
  });

  test('the student sees the pending answer on their result until the teacher decides', async () => {
    const { token, attemptId } = await setup();
    const res = await api().get(`/api/attempts/${attemptId}`).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.attempt.needsReview).toBe(true);
    expect(res.body.review.some((row) => row.pending)).toBe(true);
  });

  test('the teacher lists the pending answers and can accept one, which recomputes the score', async () => {
    const { admin, fill, attemptId } = await setup();
    const list = await api().get('/api/admin/attempts/pending').set('Authorization', `Bearer ${admin.token}`);
    expect(list.status).toBe(200);
    expect(list.body.items.length).toBe(1);
    expect(list.body.items[0].given).toBe('الإيثان');
    expect(list.body.items[0].questionId).toBe(String(fill._id));

    const before = await Attempt.findById(attemptId);
    expect(before.percent).toBe(50);

    const review = await api()
      .post(`/api/admin/attempts/${attemptId}/review`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ questionId: String(fill._id), isCorrect: true });
    expect(review.status).toBe(200);
    expect(review.body.attempt.percent).toBe(100);
    expect(review.body.attempt.needsReview).toBe(false);

    const after = await api().get('/api/admin/attempts/pending').set('Authorization', `Bearer ${admin.token}`);
    expect(after.body.items.length).toBe(0);
  });

  test('rejecting a pending answer keeps the score down and clears the review flag', async () => {
    const { admin, fill, attemptId } = await setup();
    const review = await api()
      .post(`/api/admin/attempts/${attemptId}/review`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ questionId: String(fill._id), isCorrect: false });
    expect(review.status).toBe(200);
    expect(review.body.attempt.percent).toBe(50);
    expect(review.body.attempt.needsReview).toBe(false);
  });

  test('a reviewed answer cannot be reviewed twice', async () => {
    const { admin, fill, attemptId } = await setup();
    await api()
      .post(`/api/admin/attempts/${attemptId}/review`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ questionId: String(fill._id), isCorrect: true });
    const again = await api()
      .post(`/api/admin/attempts/${attemptId}/review`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ questionId: String(fill._id), isCorrect: false });
    expect(again.status).toBe(400);
  });

  test('only an admin can read or decide the pending queue', async () => {
    const { token } = await setup();
    const res = await api().get('/api/admin/attempts/pending').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
  });
});
