/**
 * v43: the teacher's solution waits for the first submitted attempt — quiz, homework
 * and exam alike. It is never in the payload before the student has tried.
 */
const { api, makeUser, makeTree, makeQuestion, makeQuiz } = require('./helpers');
const Quiz = require('../src/models/Quiz');
const { solutionVisible } = require('../src/utils/quizVisibility');

const SOLUTION = {
  solutionVideoId: '3D11YDKVxrg',
  solutionVideoUrl: 'https://www.youtube.com/watch?v=3D11YDKVxrg',
  solutionNote: 'فيديو حل الواجب سؤال سؤال.',
};

async function submitOne(quiz, question, token, value = '0') {
  const started = await api().post(`/api/quizzes/${quiz._id}/start`).set('Authorization', `Bearer ${token}`);
  expect(started.status).toBe(201);
  const sent = await api()
    .post(`/api/attempts/${started.body.attempt._id}/submit`)
    .set('Authorization', `Bearer ${token}`)
    .send({ answers: [{ questionId: String(question._id), value }] });
  expect(sent.status).toBe(200);
  return started.body.attempt._id;
}

describe('the helper itself', () => {
  test('no attempts means no solution, whatever the kind', () => {
    expect(solutionVisible({ kind: 'quiz' }, 0)).toBe(false);
    expect(solutionVisible({ kind: 'homework' }, 0)).toBe(false);
    expect(solutionVisible({ kind: 'exam' }, 0)).toBe(false);
    expect(solutionVisible({ kind: 'quiz' }, 1)).toBe(true);
    expect(solutionVisible({ kind: 'homework' }, 2)).toBe(true);
    expect(solutionVisible({ kind: 'exam' }, 1)).toBe(true);
  });
});

describe('a homework keeps its solution until it is handed in', () => {
  test('the quiz page has no solution before the first attempt', async () => {
    const { subject } = await makeTree();
    const question = await makeQuestion(subject, { type: 'mcq', options: ['أ', 'ب'], correctIndex: 0 });
    const homework = await makeQuiz(subject, [question], { kind: 'homework', ...SOLUTION });
    const { token } = await makeUser({ email: 'v43-a@test.dev' });

    const res = await api().get(`/api/quizzes/${homework._id}`).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.quiz.hasSolution).toBe(false);
    expect(res.body.quiz.solutionVideoId).toBe('');
    expect(res.body.quiz.solutionVideoUrl).toBe('');
    expect(res.body.quiz.solutionNote).toBe('');
  });

  test('after the first submit the solution is there', async () => {
    const { subject } = await makeTree();
    const question = await makeQuestion(subject, { type: 'mcq', options: ['أ', 'ب'], correctIndex: 0 });
    const homework = await makeQuiz(subject, [question], { kind: 'homework', ...SOLUTION });
    const { token } = await makeUser({ email: 'v43-b@test.dev' });

    await submitOne(homework, question, token);

    const res = await api().get(`/api/quizzes/${homework._id}`).set('Authorization', `Bearer ${token}`);
    expect(res.body.quiz.hasSolution).toBe(true);
    expect(res.body.quiz.solutionVideoId).toBe('3D11YDKVxrg');
    expect(res.body.quiz.solutionNote).toContain('فيديو حل');
  });

  test('the result page shows the solution only for a handed-in attempt', async () => {
    const { subject } = await makeTree();
    const question = await makeQuestion(subject, { type: 'mcq', options: ['أ', 'ب'], correctIndex: 0 });
    const homework = await makeQuiz(subject, [question], { kind: 'homework', ...SOLUTION });
    const { token } = await makeUser({ email: 'v43-c@test.dev' });

    const started = await api().post(`/api/quizzes/${homework._id}/start`).set('Authorization', `Bearer ${token}`);
    const running = await api().get(`/api/attempts/${started.body.attempt._id}`).set('Authorization', `Bearer ${token}`);
    expect(running.status).toBe(200);
    expect(running.body.attempt.quiz.solutionVideoId).toBe('');

    await api()
      .post(`/api/attempts/${started.body.attempt._id}/submit`)
      .set('Authorization', `Bearer ${token}`)
      .send({ answers: [{ questionId: String(question._id), value: '0' }] });

    const done = await api().get(`/api/attempts/${started.body.attempt._id}`).set('Authorization', `Bearer ${token}`);
    expect(done.body.attempt.quiz.solutionVideoId).toBe('3D11YDKVxrg');
  });
});

describe('the lesson page follows the same rule', () => {
  test('a homework on the lesson shows no solution until it is submitted', async () => {
    const { subject, lesson } = await makeTree();
    const question = await makeQuestion(subject, { type: 'mcq', options: ['أ', 'ب'], correctIndex: 0 });
    const homework = await makeQuiz(subject, [question], { kind: 'homework', lesson: lesson._id, ...SOLUTION });
    const { token } = await makeUser({ email: 'v43-d@test.dev' });

    const before = await api().get(`/api/lessons/${lesson._id}`).set('Authorization', `Bearer ${token}`);
    const beforeCard = before.body.quizzes.find((row) => String(row.id) === String(homework._id));
    expect(beforeCard.hasSolution).toBe(false);
    expect(beforeCard.solutionVideoId).toBe('');

    await submitOne(homework, question, token);

    const after = await api().get(`/api/lessons/${lesson._id}`).set('Authorization', `Bearer ${token}`);
    const afterCard = after.body.quizzes.find((row) => String(row.id) === String(homework._id));
    expect(afterCard.hasSolution).toBe(true);
    expect(afterCard.solutionVideoId).toBe('3D11YDKVxrg');
  });
});

describe('the exam keeps its old behaviour', () => {
  test('no paper and no solution before starting, both after submitting', async () => {
    const { subject, lesson } = await makeTree();
    const question = await makeQuestion(subject, { type: 'mcq', options: ['أ', 'ب'], correctIndex: 0 });
    const exam = await makeQuiz(subject, [question], { kind: 'exam', lesson: lesson._id, durationMinutes: 20, ...SOLUTION });
    await Quiz.updateOne({ _id: exam._id }, { section: lesson.section });
    const { token } = await makeUser({ email: 'v43-e@test.dev' });

    const before = await api().get(`/api/quizzes/${exam._id}`).set('Authorization', `Bearer ${token}`);
    expect(before.body.questions).toEqual([]);
    expect(before.body.quiz.hasSolution).toBe(false);

    await submitOne(exam, question, token, '0');

    const after = await api().get(`/api/quizzes/${exam._id}`).set('Authorization', `Bearer ${token}`);
    expect(after.body.quiz.hasSolution).toBe(true);
    expect(after.body.quiz.solutionVideoId).toBe('3D11YDKVxrg');
  });
});
