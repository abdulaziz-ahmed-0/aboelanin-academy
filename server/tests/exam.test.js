const { api, makeUser, makeTree, makeQuestion, makeQuiz } = require('./helpers');
const Attempt = require('../src/models/Attempt');

async function setupExam(overrides = {}) {
  const tree = await makeTree();
  const { subject } = tree;
  const mcq = await makeQuestion(subject, { type: 'mcq', text: 'الإزاحة كمية', options: ['قياسية', 'متجهة'], correctIndex: 1 });
  const tf = await makeQuestion(subject, { type: 'truefalse', text: 'المسافة كمية متجهة', options: ['صح', 'غلط'], correctIndex: null, correctBoolean: false });
  const fill = await makeQuestion(subject, { type: 'fill', text: 'العجلة هي معدل تغير ..........', options: [], correctIndex: null, acceptedAnswers: ['السرعة'] });
  const exam = await makeQuiz(subject, [mcq, tf, fill], { kind: 'exam', durationMinutes: 20, ...overrides });
  return { ...tree, subject, mcq, tf, fill, exam };
}

async function expire(attemptId) {
  await Attempt.updateOne({ _id: attemptId }, { expiresAt: new Date(Date.now() - 60 * 1000) });
}

describe('Exam strict mode', () => {
  test('the paper is not in the exam page before the student starts', async () => {
    const { exam } = await setupExam();
    const { token } = await makeUser({ email: 'exam1@test.dev' });
    const res = await api().get(`/api/quizzes/${exam._id}`).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.quiz.kind).toBe('exam');
    expect(res.body.questions).toEqual([]);
    expect(res.body.questionCount).toBe(3);
    expect(res.body.openAttempt).toBeNull();
  });

  test('a practice quiz still opens with its questions', async () => {
    const { subject } = await makeTree();
    const question = await makeQuestion(subject, { type: 'mcq', text: 'سؤال', options: ['أ', 'ب'], correctIndex: 0 });
    const quiz = await makeQuiz(subject, [question], { kind: 'quiz' });
    const { token } = await makeUser({ email: 'exam2@test.dev' });
    const res = await api().get(`/api/quizzes/${quiz._id}`).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.questions).toHaveLength(1);
    expect(res.body.questionCount).toBe(1);
  });

  test('an exam without a duration is refused with a clear Arabic message', async () => {
    const { exam } = await setupExam({ durationMinutes: 0 });
    const { token } = await makeUser({ email: 'exam3@test.dev' });
    const res = await api().post(`/api/quizzes/${exam._id}/start`).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(400);
    expect(res.body.error.message).toContain('مدة');
    expect(await Attempt.countDocuments({ quiz: exam._id })).toBe(0);
  });

  test('starting an exam hands over the paper and a server deadline', async () => {
    const { exam } = await setupExam();
    const { token } = await makeUser({ email: 'exam4@test.dev' });
    const res = await api().post(`/api/quizzes/${exam._id}/start`).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(201);
    expect(res.body.questions).toHaveLength(3);
    expect(res.body.attempt.status).toBe('in_progress');
    expect(new Date(res.body.attempt.expiresAt).getTime()).toBeGreaterThan(Date.now());

    const detail = await api().get(`/api/quizzes/${exam._id}`).set('Authorization', `Bearer ${token}`);
    expect(detail.body.questions).toHaveLength(3);
    expect(detail.body.openAttempt.remainingSeconds).toBeGreaterThan(0);
  });

  test('leaving an exam does not cancel it and does not free the attempt', async () => {
    const { exam } = await setupExam({ attemptsAllowed: 1 });
    const { token } = await makeUser({ email: 'exam5@test.dev' });
    const started = await api().post(`/api/quizzes/${exam._id}/start`).set('Authorization', `Bearer ${token}`);

    const cancelled = await api()
      .delete(`/api/attempts/${started.body.attempt._id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(cancelled.status).toBe(400);
    expect(cancelled.body.error.message).toContain('الامتحان مش بيتلغي');

    const still = await Attempt.findById(started.body.attempt._id);
    expect(still).not.toBeNull();
    expect(still.status).toBe('in_progress');

    const detail = await api().get(`/api/quizzes/${exam._id}`).set('Authorization', `Bearer ${token}`);
    expect(detail.body.openAttempt.id).toBe(String(started.body.attempt._id));
  });

  test('autosave keeps the answers without grading or submitting them', async () => {
    const { exam, mcq, fill } = await setupExam();
    const { token } = await makeUser({ email: 'exam6@test.dev' });
    const started = await api().post(`/api/quizzes/${exam._id}/start`).set('Authorization', `Bearer ${token}`);

    const res = await api()
      .patch(`/api/attempts/${started.body.attempt._id}/answers`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        answers: [
          { questionId: String(mcq._id), value: '1' },
          { questionId: String(fill._id), value: 'السرعة' },
        ],
      });
    expect(res.status).toBe(200);
    expect(res.body.saved).toBe(2);
    expect(res.body.total).toBe(2);

    const stored = await Attempt.findById(started.body.attempt._id);
    expect(stored.status).toBe('in_progress');
    expect(stored.score).toBe(0);
    expect(stored.percent).toBe(0);
    expect(stored.submittedAt).toBeNull();
    expect(stored.answers.map((row) => row.value).sort()).toEqual(['1', 'السرعة']);

    const detail = await api().get(`/api/quizzes/${exam._id}`).set('Authorization', `Bearer ${token}`);
    const restored = detail.body.openAttempt.answers.reduce((all, row) => ({ ...all, [row.questionId]: row.value }), {});
    expect(restored[String(mcq._id)]).toBe('1');
    expect(restored[String(fill._id)]).toBe('السرعة');
  });

  test('autosave ignores questions that are not on this paper', async () => {
    const { subject, exam, mcq } = await setupExam();
    const outsider = await makeQuestion(subject, { type: 'mcq', text: 'سؤال مش في الامتحان', options: ['أ', 'ب'], correctIndex: 0 });
    const { token } = await makeUser({ email: 'exam7@test.dev' });
    const started = await api().post(`/api/quizzes/${exam._id}/start`).set('Authorization', `Bearer ${token}`);

    const res = await api()
      .patch(`/api/attempts/${started.body.attempt._id}/answers`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        answers: [
          { questionId: String(mcq._id), value: '1' },
          { questionId: String(outsider._id), value: '0' },
        ],
      });
    expect(res.status).toBe(200);
    expect(res.body.saved).toBe(1);
    const stored = await Attempt.findById(started.body.attempt._id);
    expect(stored.answers).toHaveLength(1);
  });

  test('autosave belongs to the student who owns the attempt', async () => {
    const { exam, mcq } = await setupExam();
    const owner = await makeUser({ email: 'exam8a@test.dev' });
    const other = await makeUser({ email: 'exam8b@test.dev' });
    const started = await api().post(`/api/quizzes/${exam._id}/start`).set('Authorization', `Bearer ${owner.token}`);

    const res = await api()
      .patch(`/api/attempts/${started.body.attempt._id}/answers`)
      .set('Authorization', `Bearer ${other.token}`)
      .send({ answers: [{ questionId: String(mcq._id), value: '0' }] });
    expect(res.status).toBe(403);
    const stored = await Attempt.findById(started.body.attempt._id);
    expect(stored.answers).toHaveLength(0);
  });

  test('autosave is refused once the exam time is over', async () => {
    const { exam, mcq } = await setupExam();
    const { token } = await makeUser({ email: 'exam9@test.dev' });
    const started = await api().post(`/api/quizzes/${exam._id}/start`).set('Authorization', `Bearer ${token}`);
    await expire(started.body.attempt._id);

    const res = await api()
      .patch(`/api/attempts/${started.body.attempt._id}/answers`)
      .set('Authorization', `Bearer ${token}`)
      .send({ answers: [{ questionId: String(mcq._id), value: '1' }] });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toContain('الوقت خلص');

    const stored = await Attempt.findById(started.body.attempt._id);
    expect(stored.status).toBe('in_progress');
    expect(stored.answers).toHaveLength(0);
  });

  test('reading an exam after its deadline hands it in with the saved answers', async () => {
    const { subject } = await makeTree();
    const mcq = await makeQuestion(subject, { type: 'mcq', text: 'الإزاحة كمية', options: ['قياسية', 'متجهة'], correctIndex: 1 });
    const exam = await makeQuiz(subject, [mcq], { kind: 'exam', durationMinutes: 10 });
    const { token } = await makeUser({ email: 'exam10@test.dev' });
    const started = await api().post(`/api/quizzes/${exam._id}/start`).set('Authorization', `Bearer ${token}`);

    await api()
      .patch(`/api/attempts/${started.body.attempt._id}/answers`)
      .set('Authorization', `Bearer ${token}`)
      .send({ answers: [{ questionId: String(mcq._id), value: '1' }] });
    await expire(started.body.attempt._id);

    const detail = await api().get(`/api/quizzes/${exam._id}`).set('Authorization', `Bearer ${token}`);
    expect(detail.status).toBe(200);
    expect(detail.body.openAttempt).toBeNull();
    expect(detail.body.questions).toEqual([]);
    expect(detail.body.autoSubmitted.id).toBe(String(started.body.attempt._id));
    expect(detail.body.autoSubmitted.percent).toBe(100);
    expect(detail.body.myAttempts).toBe(1);

    const stored = await Attempt.findById(started.body.attempt._id);
    expect(stored.status).toBe('submitted');
    expect(stored.autoSubmitted).toBe(true);
    expect(stored.percent).toBe(100);
    expect(stored.answers[0].isCorrect).toBe(true);
  });

  test('a used up exam attempt cannot be started again', async () => {
    const { exam, mcq } = await setupExam({ attemptsAllowed: 1 });
    const { token } = await makeUser({ email: 'exam11@test.dev' });
    const started = await api().post(`/api/quizzes/${exam._id}/start`).set('Authorization', `Bearer ${token}`);
    await api()
      .post(`/api/attempts/${started.body.attempt._id}/submit`)
      .set('Authorization', `Bearer ${token}`)
      .send({ answers: [{ questionId: String(mcq._id), value: '1' }] });

    const again = await api().post(`/api/quizzes/${exam._id}/start`).set('Authorization', `Bearer ${token}`);
    expect(again.status).toBe(400);
    expect(again.body.error.message).toContain('كل المحاولات');
  });

  test('a running exam paper has no review to read', async () => {
    const { exam } = await setupExam();
    const { token } = await makeUser({ email: 'exam12@test.dev' });
    const started = await api().post(`/api/quizzes/${exam._id}/start`).set('Authorization', `Bearer ${token}`);

    const res = await api().get(`/api/attempts/${started.body.attempt._id}`).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(400);
    expect(res.body.error.message).toContain('الامتحان لسه شغال');
  });

  test('starting again while the exam runs resumes the same paper and the same deadline', async () => {
    const { exam } = await setupExam();
    const { token } = await makeUser({ email: 'exam13@test.dev' });
    const first = await api().post(`/api/quizzes/${exam._id}/start`).set('Authorization', `Bearer ${token}`);
    const second = await api().post(`/api/quizzes/${exam._id}/start`).set('Authorization', `Bearer ${token}`);
    expect(second.body.attempt._id).toBe(first.body.attempt._id);
    expect(second.body.attempt.expiresAt).toBe(first.body.attempt.expiresAt);
    expect(second.body.questions).toHaveLength(3);
    expect(await Attempt.countDocuments({ quiz: exam._id })).toBe(1);
  });
});

describe('Exam solution is hidden until the paper is handed in', () => {
  const SOLUTION = { solutionVideoId: '3D11YDKVxrg', solutionVideoUrl: 'https://www.youtube.com/watch?v=3D11YDKVxrg', solutionNote: 'فيديو حل الامتحان سؤال سؤال.' };

  test('the exam page carries no solution video and no solution note before starting', async () => {
    const { exam } = await setupExam(SOLUTION);
    const { token } = await makeUser({ email: 'sol1@test.dev' });
    const res = await api().get(`/api/quizzes/${exam._id}`).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.quiz.solutionVideoId).toBe('');
    expect(res.body.quiz.solutionVideoUrl).toBe('');
    expect(res.body.quiz.solutionNote).toBe('');
    expect(res.body.quiz.hasSolution).toBe(false);
  });

  test('the solution comes back on the exam page after a submitted attempt', async () => {
    const { exam, mcq } = await setupExam(SOLUTION);
    const { token } = await makeUser({ email: 'sol2@test.dev' });
    const started = await api().post(`/api/quizzes/${exam._id}/start`).set('Authorization', `Bearer ${token}`);
    await api()
      .post(`/api/attempts/${started.body.attempt._id}/submit`)
      .set('Authorization', `Bearer ${token}`)
      .send({ answers: [{ questionId: String(mcq._id), value: '1' }] });

    const res = await api().get(`/api/quizzes/${exam._id}`).set('Authorization', `Bearer ${token}`);
    expect(res.body.quiz.solutionVideoId).toBe('3D11YDKVxrg');
    expect(res.body.quiz.solutionNote).toContain('فيديو حل');
  });

  test('a practice quiz gives its solution after the first submit, not before', async () => {
    // v43: the rule is one rule for every kind — the student answers first
    const { subject } = await makeTree();
    const question = await makeQuestion(subject, { type: 'mcq', text: 'سؤال', options: ['أ', 'ب'], correctIndex: 0 });
    const quiz = await makeQuiz(subject, [question], { kind: 'quiz', ...SOLUTION });
    const { token } = await makeUser({ email: 'sol3@test.dev' });

    const before = await api().get(`/api/quizzes/${quiz._id}`).set('Authorization', `Bearer ${token}`);
    expect(before.body.quiz.solutionVideoId).toBe('');
    expect(before.body.quiz.solutionNote).toBe('');

    const started = await api().post(`/api/quizzes/${quiz._id}/start`).set('Authorization', `Bearer ${token}`);
    await api()
      .post(`/api/attempts/${started.body.attempt._id}/submit`)
      .set('Authorization', `Bearer ${token}`)
      .send({ answers: [{ questionId: String(question._id), value: '0' }] });

    const res = await api().get(`/api/quizzes/${quiz._id}`).set('Authorization', `Bearer ${token}`);
    expect(res.body.quiz.solutionVideoId).toBe('3D11YDKVxrg');
    expect(res.body.quiz.solutionNote).toContain('فيديو حل');
  });

  test('the subject listing hides an exam solution until the student hands it in', async () => {
    const { subject, exam, mcq } = await setupExam(SOLUTION);
    const { token } = await makeUser({ email: 'sol4@test.dev' });

    const before = await api().get(`/api/subjects/${subject.slug}`).set('Authorization', `Bearer ${token}`);
    const examCard = before.body.standaloneQuizzes.find((row) => String(row.id) === String(exam._id));
    expect(examCard.kind).toBe('exam');
    expect(examCard.hasSolution).toBe(false);
    expect(examCard.solutionVideoId).toBe('');
    expect(examCard.solutionVideoUrl).toBe('');

    const started = await api().post(`/api/quizzes/${exam._id}/start`).set('Authorization', `Bearer ${token}`);
    await api()
      .post(`/api/attempts/${started.body.attempt._id}/submit`)
      .set('Authorization', `Bearer ${token}`)
      .send({ answers: [{ questionId: String(mcq._id), value: '1' }] });

    const after = await api().get(`/api/subjects/${subject.slug}`).set('Authorization', `Bearer ${token}`);
    const afterCard = after.body.standaloneQuizzes.find((row) => String(row.id) === String(exam._id));
    expect(afterCard.hasSolution).toBe(true);
    expect(afterCard.solutionVideoId).toBe('3D11YDKVxrg');
  });

  test('the subject listing links a practice quiz solution once it has been handed in', async () => {
    // the rule is the same for every kind since v43: answer first, then the solution
    const { subject, lesson } = await makeTree();
    const question = await makeQuestion(subject, { type: 'mcq', text: 'سؤال', options: ['أ', 'ب'], correctIndex: 0 });
    const quiz = await makeQuiz(subject, [question], { kind: 'quiz', lesson: lesson._id, section: lesson.section, ...SOLUTION });
    const { token } = await makeUser({ email: 'sol5@test.dev' });

    const before = await api().get(`/api/subjects/${subject.slug}`).set('Authorization', `Bearer ${token}`);
    const beforeCard = before.body.standaloneQuizzes.find((row) => String(row.id) === String(quiz._id))
      || before.body.units.flatMap((unit) => unit.sections.flatMap((section) => section.quizzes)).find((row) => String(row.id) === String(quiz._id));
    expect(beforeCard.hasSolution).toBe(false);
    expect(beforeCard.solutionVideoId).toBe('');

    const started = await api().post(`/api/quizzes/${quiz._id}/start`).set('Authorization', `Bearer ${token}`);
    await api()
      .post(`/api/attempts/${started.body.attempt._id}/submit`)
      .set('Authorization', `Bearer ${token}`)
      .send({ answers: [{ questionId: String(question._id), value: '0' }] });

    const res = await api().get(`/api/subjects/${subject.slug}`).set('Authorization', `Bearer ${token}`);
    const card = res.body.standaloneQuizzes.find((row) => String(row.id) === String(quiz._id))
      || res.body.units.flatMap((unit) => unit.sections.flatMap((section) => section.quizzes)).find((row) => String(row.id) === String(quiz._id));
    expect(card.hasSolution).toBe(true);
    expect(card.solutionVideoId).toBe('3D11YDKVxrg');
  });

  test('the lesson page hides an exam solution until the student hands it in', async () => {
    const { subject, lesson, mcq, exam } = await setupExam(SOLUTION);
    // put the exam on the lesson so it shows in the lesson's quiz list
    const Quiz = require('../src/models/Quiz');
    await Quiz.updateOne({ _id: exam._id }, { lesson: lesson._id, section: lesson.section, subject: subject._id });
    const { token } = await makeUser({ email: 'sol6@test.dev' });

    const before = await api().get(`/api/lessons/${lesson._id}`).set('Authorization', `Bearer ${token}`);
    const card = before.body.quizzes.find((row) => String(row.id) === String(exam._id));
    expect(card.kind).toBe('exam');
    expect(card.hasSolution).toBe(false);
    expect(card.solutionVideoId).toBe('');

    const started = await api().post(`/api/quizzes/${exam._id}/start`).set('Authorization', `Bearer ${token}`);
    await api()
      .post(`/api/attempts/${started.body.attempt._id}/submit`)
      .set('Authorization', `Bearer ${token}`)
      .send({ answers: [{ questionId: String(mcq._id), value: '1' }] });

    const after = await api().get(`/api/lessons/${lesson._id}`).set('Authorization', `Bearer ${token}`);
    const afterCard = after.body.quizzes.find((row) => String(row.id) === String(exam._id));
    expect(afterCard.hasSolution).toBe(true);
    expect(afterCard.solutionVideoId).toBe('3D11YDKVxrg');
  });
});
