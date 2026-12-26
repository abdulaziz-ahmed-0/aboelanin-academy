/**
 * v48: an answer that still waits for the teacher must not show the answer key.
 *
 * A fill answer that matched nothing is marked pending, and the result page already
 * said «في انتظار التصحيح» - but it also printed «الصح: …» next to it, because the API
 * sent the accepted answers and the explanation along with the pending row. The key
 * now stays hidden until the teacher decides, and shows once the answer is decided.
 */
const { api, makeAdmin, makeUser, makeTree, makeQuestion, makeQuiz } = require('./helpers');

async function pendingFill() {
  const tree = await makeTree();
  const fill = await makeQuestion(tree.subject, {
    type: 'fill',
    text: 'الرمز الكيميائي للصوديوم',
    options: [],
    correctIndex: null,
    acceptedAnswers: ['Na'],
    explanation: 'الصوديوم رمزه Na.',
  });
  const quiz = await makeQuiz(tree.subject, [fill]);
  const student = await makeUser({ email: 'v48-student@test.dev' });
  const admin = await makeAdmin({ email: 'v48-admin@test.dev' });

  const started = await api().post(`/api/quizzes/${quiz._id}/start`).set('Authorization', `Bearer ${student.token}`);
  const attemptId = started.body.attempt._id;
  const submitted = await api()
    .post(`/api/attempts/${attemptId}/submit`)
    .set('Authorization', `Bearer ${student.token}`)
    .send({ answers: [{ questionId: String(fill._id), value: 'حاجة غلط' }] });

  return { fill, quiz, student, admin, attemptId, submitted };
}

async function resultOf(attemptId, token) {
  const res = await api().get(`/api/attempts/${attemptId}`).set('Authorization', `Bearer ${token}`);
  expect(res.status).toBe(200);
  return res.body.review[0];
}

test('the submit response does not carry the answer key for a pending answer', async () => {
  const { submitted } = await pendingFill();
  expect(submitted.status).toBe(200);
  const row = submitted.body.review[0];
  expect(row.pending).toBe(true);
  expect(row.acceptedAnswers).toEqual([]);
  expect(row.explanation).toBe('');
  expect(row.correctIndex).toBeNull();
  expect(row.correctBoolean).toBeNull();
});

test('the result page keeps the key hidden while the answer waits for the teacher', async () => {
  const { attemptId, student } = await pendingFill();
  const row = await resultOf(attemptId, student.token);
  expect(row.pending).toBe(true);
  expect(row.acceptedAnswers).toEqual([]);
  expect(row.explanation).toBe('');
});

test('once the teacher accepts it the key shows and the percent is recomputed', async () => {
  const { attemptId, student, admin, fill } = await pendingFill();
  const review = await api()
    .post(`/api/admin/attempts/${attemptId}/review`)
    .set('Authorization', `Bearer ${admin.token}`)
    .send({ questionId: String(fill._id), isCorrect: true });
  expect(review.status).toBe(200);
  expect(review.body.attempt.percent).toBe(100);
  expect(review.body.attempt.needsReview).toBe(false);

  const row = await resultOf(attemptId, student.token);
  expect(row.pending).toBe(false);
  expect(row.isCorrect).toBe(true);
  expect(row.acceptedAnswers).toEqual(['Na']);
  expect(row.explanation).toBe('الصوديوم رمزه Na.');
});

test('once the teacher rejects it the key shows and the score stays down', async () => {
  const { attemptId, student, admin, fill } = await pendingFill();
  const review = await api()
    .post(`/api/admin/attempts/${attemptId}/review`)
    .set('Authorization', `Bearer ${admin.token}`)
    .send({ questionId: String(fill._id), isCorrect: false });
  expect(review.status).toBe(200);
  expect(review.body.attempt.percent).toBe(0);

  const row = await resultOf(attemptId, student.token);
  expect(row.pending).toBe(false);
  expect(row.isCorrect).toBe(false);
  expect(row.acceptedAnswers).toEqual(['Na']);
});
