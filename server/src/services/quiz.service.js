const Quiz = require('../models/Quiz');
const Question = require('../models/Question');
const Attempt = require('../models/Attempt');
const Lesson = require('../models/Lesson');
const ApiError = require('../utils/ApiError');
const { completeLesson } = require('./lesson.service');
const { isExam, solutionVisible } = require('../utils/quizVisibility');
const { lessonVideo } = require('../utils/video');
const Subject = require('../models/Subject');

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

function normalizeAnswer(value) {
  let text = String(value || '');
  text = text.replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)));
  text = text.replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)));
  return text
    .replace(/\u0640/g, '')
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ');
}

/**
 * Grade one answer.
 *
 * Choice and true/false are decided here and now. A fill answer is decided here
 * only when it matches an accepted answer after normalisation; anything else is
 * neither right nor wrong yet, it goes to the teacher as pending.
 */
function gradeAnswer(question, value) {
  if (question.type === 'mcq' || question.type === 'truefalse') {
    return { correct: isAnswerCorrect(question, value), pending: false };
  }
  const normalized = normalizeAnswer(value);
  if (!normalized) return { correct: false, pending: false };
  const accepted = (question.acceptedAnswers || []).map(normalizeAnswer).filter(Boolean);
  if (!accepted.length) return { correct: false, pending: true };
  if (accepted.includes(normalized)) return { correct: true, pending: false };
  return { correct: false, pending: true };
}

function isAnswerCorrect(question, value) {
  if (question.type === 'mcq') {
    return question.correctIndex !== null && Number(value) === Number(question.correctIndex);
  }
  if (question.type === 'truefalse') {
    if (value === '' || value === undefined || value === null) return false;
    const given = String(value) === 'true';
    return given === Boolean(question.correctBoolean);
  }
  const normalized = normalizeAnswer(value);
  if (!normalized) return false;
  return (question.acceptedAnswers || []).some((answer) => normalizeAnswer(answer) === normalized);
}

function windowState(quiz, now = new Date()) {
  if (quiz.windowFrom && now < quiz.windowFrom) return 'before';
  if (quiz.windowTo && now > quiz.windowTo) return 'after';
  return 'open';
}

// A teacher may open and take a quiz as a practice run. The attempt is stored
// with trial: true and every student-facing and results query skips those rows,
// so a trial can never reach student results, averages or a parent report.
function assertStudent() {}

function isPast(attempt) {
  return Boolean(attempt && attempt.expiresAt) && Date.now() > new Date(attempt.expiresAt).getTime();
}

// A guest has no account: their attempts hang off a key the browser keeps.
function ownerFilter(user, guestKey) {
  if (user) return { user: user._id };
  if (guestKey) return { guestKey, user: null };
  return null;
}

function ownsAttempt(attempt, user, guestKey) {
  if (user) return String(attempt.user || '') === String(user._id);
  return Boolean(guestKey) && !attempt.user && attempt.guestKey === guestKey;
}

const GUEST_BLOCKED = 'سجّل حسابك الأول — الكويزات والامتحانات دي للطلبة المسجلين';

// A student only opens content from the grade they signed up for. The free trial
// exam belongs to no grade, so it stays open to everyone.
async function assertSameGrade(quiz, user) {
  if (!user || user.role !== 'student' || quiz.isFreeForAll) return;
  // a student whose grade is missing (or points at a grade that no longer exists) is
  // asked to pick one; the old code returned here and opened every grade's papers
  if (!user.grade) throw new ApiError(403, 'اختار صفك الأول عشان تفتح الكويزات', { code: 'grade-missing' });
  if (!quiz.subject) return;
  const subject = await Subject.findById(quiz.subject);
  if (!subject || !subject.grade) return;
  if (String(subject.grade) !== String(user.grade)) {
    throw new ApiError(403, 'المحتوى ده مش لصفك — ارجع لمواد صفك', { code: 'grade-mismatch' });
  }
}

function savedAnswers(attempt) {
  return (attempt.answers || []).map((row) => ({ questionId: String(row.question), value: row.value }));
}

// A submitted attempt is closed; an expired running one is handed in with what
// was saved, never deleted, so a closed tab cannot cost the student the paper.
async function closeIfExpired(attempt, user, guestKey) {
  if (!attempt || !isPast(attempt)) return null;
  try {
    return await submitAttempt(attempt._id, user, savedAnswers(attempt), { auto: true, guestKey });
  } catch (err) {
    return null;
  }
}

async function buildQuestionPayload(quiz) {
  const questionIds = (quiz.questions || []).map((entry) => entry.question);
  const questions = await Question.find({ _id: { $in: questionIds } });
  const byId = new Map(questions.map((question) => [String(question._id), question]));

  return (quiz.questions || [])
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((entry) => {
      const question = byId.get(String(entry.question));
      if (!question) return null;
      return {
        id: question._id,
        type: question.type,
        text: question.text,
        options: question.options,
        images: question.images || [],
        points: entry.points || question.points || 1,
      };
    })
    .filter(Boolean);
}

async function getQuizForStudent(idOrSlug, user, guestKey) {
  assertStudent(user);
  const quiz = await Quiz.findById(idOrSlug).catch(() => null);
  if (!quiz || !quiz.isPublished) throw ApiError.notFound('الكويز ده مش موجود');

  // the shop window is open to guests; the papers are not, except the free trial exam
  if (!user && !quiz.isFreeForAll) throw ApiError.unauthorized(GUEST_BLOCKED);
  await assertSameGrade(quiz, user);

  const state = windowState(quiz);
  if (state === 'before') throw ApiError.forbidden('الكويز لسه مفتحش');
  if (state === 'after') throw ApiError.forbidden('ميعاد الكويز خلص');

  const paper = await buildQuestionPayload(quiz);

  const owner = ownerFilter(user, guestKey);
  let open = owner ? await Attempt.findOne({ ...owner, quiz: quiz._id, status: 'in_progress' }) : null;
  let autoSubmitted = null;
  if (open && isPast(open)) {
    const closed = await closeIfExpired(open, user, guestKey);
    if (closed) autoSubmitted = { id: String(open._id), percent: closed.attempt.percent };
    open = null;
  }

  const attempts = owner ? await Attempt.find({ ...owner, quiz: quiz._id, status: 'submitted' }) : [];
  const lesson = quiz.lesson ? await Lesson.findById(quiz.lesson) : null;
  // the teacher's solution waits for the first submitted attempt, for every kind
  const canSeeSolution = solutionVisible(quiz, attempts.length);
  const remainingSeconds = open && open.expiresAt
    ? Math.max(0, Math.round((new Date(open.expiresAt).getTime() - Date.now()) / 1000))
    : null;

  // exam questions leave the server only with a running attempt
  const payload = isExam(quiz) && !open ? [] : paper;

  return {
    quiz: {
      id: quiz._id,
      title: quiz.title,
      description: quiz.description,
      kind: quiz.kind,
      durationMinutes: quiz.durationMinutes,
      attemptsAllowed: quiz.attemptsAllowed,
      showAnswers: quiz.showAnswers,
      solutionVideoId: canSeeSolution ? quiz.solutionVideoId : '',
      solutionVideoUrl: canSeeSolution ? quiz.solutionVideoUrl : '',
      solutionNote: canSeeSolution ? quiz.solutionNote : '',
      // the page needs to know whether a solution exists at all, not just its id
      hasSolution: canSeeSolution && Boolean(quiz.solutionVideoId || quiz.solutionVideoUrl),
      windowFrom: quiz.windowFrom,
      windowTo: quiz.windowTo,
      countsTowardsGrade: quiz.countsTowardsGrade,
      lesson: lesson ? { id: lesson._id, title: lesson.title } : null,
    },
    questions: payload,
    questionCount: paper.length,
    autoSubmitted,
    myAttempts: attempts.length,
    openAttempt: open
      ? {
        id: open._id,
        startedAt: open.startedAt,
        expiresAt: open.expiresAt,
        remainingSeconds,
        answers: savedAnswers(open),
        savedAt: open.lastSavedAt || null,
      }
      : null,
    bestScore: attempts.length ? Math.round(Math.max(...attempts.map((a) => a.percent))) : null,
    averageScore: attempts.length
      ? Math.round(attempts.reduce((sum, a) => sum + a.percent, 0) / attempts.length)
      : null,
  };
}

async function startAttempt(quizId, user, guestKey) {
  assertStudent(user);
  const quiz = await Quiz.findById(quizId);
  if (!quiz || !quiz.isPublished) throw ApiError.notFound('الكويز ده مش موجود');

  if (!user && !quiz.isFreeForAll) throw ApiError.unauthorized(GUEST_BLOCKED);
  await assertSameGrade(quiz, user);
  const owner = ownerFilter(user, guestKey);
  if (!owner) throw ApiError.badRequest('مش قادرين نفتح المحاولة، حدّث الصفحة وجرّب تاني');

  const state = windowState(quiz);
  if (state !== 'open') throw ApiError.forbidden(state === 'before' ? 'الكويز لسه مفتحش' : 'ميعاد الكويز خلص');

  // an exam without a duration has no deadline to enforce, so it cannot run as one
  const duration = Number(quiz.durationMinutes) || 0;
  if (isExam(quiz) && duration <= 0) {
    throw ApiError.badRequest('الامتحان لازم يكون ليه مدة محددة قبل ما يفتح للطلبة. كلّم المستر يظبط مدة الامتحان');
  }

  const submitted = await Attempt.countDocuments({ ...owner, quiz: quiz._id, status: 'submitted' });
  if (quiz.attemptsAllowed > 0 && submitted >= quiz.attemptsAllowed) {
    throw ApiError.badRequest('استهلكت كل المحاولات المتاحة');
  }

  // an unfinished attempt is resumed instead of piling up, unless its time ran out
  const open = await Attempt.findOne({ ...owner, quiz: quiz._id, status: 'in_progress' });
  if (open) {
    if (!isPast(open)) return { attempt: open, questions: await buildQuestionPayload(quiz) };
    await closeIfExpired(open, user, guestKey);
    throw ApiError.badRequest('وقت المحاولة دي خلص واتسلّمت لوحدها بإجاباتك المحفوظة. ابدأ محاولة جديدة');
  }

  const attempt = await Attempt.create({
    user: user ? user._id : null,
    guestKey: user ? null : guestKey,
    trial: Boolean(user && user.role === 'admin'),
    quiz: quiz._id,
    subject: quiz.subject,
    totalPoints: (quiz.questions || []).reduce((sum, entry) => sum + (entry.points || 1), 0),
    status: 'in_progress',
    startedAt: new Date(),
    expiresAt: duration > 0 ? new Date(Date.now() + duration * 60 * 1000) : null,
  });

  return { attempt, questions: await buildQuestionPayload(quiz) };
}

// Autosave: an answer sheet is kept while the attempt runs, so a closed tab or a
// dropped connection does not throw away the student's work. Nothing is graded
// and nothing is submitted here; the deadline is still the server's.
async function saveAnswers(attemptId, user, answersInput, guestKey) {
  const attempt = await Attempt.findById(attemptId);
  if (!attempt) throw ApiError.notFound('المحاولة دي مش موجودة');
  if (!ownsAttempt(attempt, user, guestKey)) throw ApiError.forbidden();
  if (attempt.status !== 'in_progress') throw ApiError.badRequest('المحاولة دي اتسلّمت خلاص');
  if (isPast(attempt)) throw ApiError.badRequest('الوقت خلص — الإجابات مش بتتحفظ بعد انتهاء وقت الامتحان');

  const quiz = await Quiz.findById(attempt.quiz);
  if (!quiz) throw ApiError.notFound('الكويز ده مش موجود');
  const valid = new Set((quiz.questions || []).map((entry) => String(entry.question)));

  const byQuestion = new Map((attempt.answers || []).map((row) => [String(row.question), row]));
  let saved = 0;
  for (const answer of answersInput || []) {
    const questionId = String((answer && (answer.questionId || answer.question)) || '');
    if (!valid.has(questionId)) continue;
    const value = answer.value === undefined || answer.value === null ? '' : String(answer.value);
    byQuestion.set(questionId, {
      question: questionId,
      value,
      isCorrect: false,
      pending: false,
      points: 0,
      maxPoints: 0,
    });
    saved += 1;
  }

  attempt.answers = [...byQuestion.values()];
  attempt.lastSavedAt = new Date();
  await attempt.save();

  return { saved, savedAt: attempt.lastSavedAt, total: attempt.answers.length, expiresAt: attempt.expiresAt };
}

async function submitAttempt(attemptId, user, answersInput, options = {}) {
  const attempt = await Attempt.findById(attemptId);
  if (!attempt) throw ApiError.notFound('المحاولة دي مش موجودة');
  if (!ownsAttempt(attempt, user, options.guestKey)) throw ApiError.forbidden();
  if (attempt.status === 'submitted') throw ApiError.badRequest('المحاولة دي اتسلّمت قبل كده');

  const late = Boolean(attempt.expiresAt) && Date.now() > new Date(attempt.expiresAt).getTime();
  const auto = Boolean(options.auto) || late;

  const quiz = await Quiz.findById(attempt.quiz);
  if (!quiz) throw ApiError.notFound('الكويز ده مش موجود');

  const questionIds = (quiz.questions || []).map((entry) => entry.question);
  const questions = await Question.find({ _id: { $in: questionIds } });
  const byId = new Map(questions.map((question) => [String(question._id), question]));
  // after the deadline the server grades the answers it saved before it, never a
  // payload that arrives late - otherwise an exam could be finished in the corridor
  const incoming = late && !options.auto ? savedAnswers(attempt) : answersInput || [];
  const given = new Map(incoming.map((answer) => [String(answer.questionId), answer.value]));

  let score = 0;
  let totalPoints = 0;
  let pendingCount = 0;
  const graded = [];

  for (const entry of quiz.questions || []) {
    const question = byId.get(String(entry.question));
    if (!question) continue;
    const maxPoints = entry.points || question.points || 1;
    const value = given.get(String(question._id));
    const { correct, pending } = gradeAnswer(question, value);
    totalPoints += maxPoints;
    if (correct) score += maxPoints;
    if (pending) pendingCount += 1;
    graded.push({
      question: question._id,
      value: value === undefined || value === null ? '' : String(value),
      isCorrect: correct,
      pending,
      points: correct ? maxPoints : 0,
      maxPoints,
    });
    // a pending answer is not counted as answered-and-wrong, so the question stats stay honest
    if (!pending) {
      await Question.updateOne({ _id: question._id }, { $inc: { timesAnswered: 1, timesCorrect: correct ? 1 : 0 } });
    }
  }

  const percent = totalPoints ? Math.round((score / totalPoints) * 100) : 0;
  const rawSeconds = Math.max(0, Math.round((Date.now() - new Date(attempt.startedAt).getTime()) / 1000));
  const allowedSeconds = Number(quiz.durationMinutes) > 0 ? Number(quiz.durationMinutes) * 60 : null;
  const secondsSpent = allowedSeconds ? Math.min(rawSeconds, allowedSeconds) : rawSeconds;

  attempt.answers = graded;
  attempt.score = score;
  attempt.totalPoints = totalPoints;
  attempt.percent = percent;
  attempt.status = 'submitted';
  attempt.submittedAt = new Date();
  attempt.secondsSpent = secondsSpent;
  attempt.autoSubmitted = auto;
  attempt.pendingCount = pendingCount;
  attempt.needsReview = pendingCount > 0;
  await attempt.save();

  // finishing the lesson's quiz counts as finishing the lesson when there is no
  // video to watch; a lesson with a video keeps its 90% rule
  if (quiz.lesson && !attempt.trial && !attempt.needsReview) {
    const lesson = await Lesson.findById(quiz.lesson);
    if (lesson && !lessonVideo(lesson).hasVideo && percent >= 50) {
      await completeLesson(lesson._id, attempt.user, lesson.subject, lesson.section);
    }
  }

  const review = (quiz.questions || []).map((entry) => {
    const question = byId.get(String(entry.question));
    const answer = graded.find((row) => String(row.question) === String(entry.question));
    // an answer that still waits for the teacher keeps the answer key hidden: showing
    // it here would hand out the model answer while the question is still undecided
    const revealed = quiz.showAnswers && !(answer && answer.pending);
    return {
      questionId: question._id,
      text: question.text,
      type: question.type,
      options: question.options,
      correctIndex: revealed ? question.correctIndex : null,
      correctBoolean: revealed ? question.correctBoolean : null,
      acceptedAnswers: revealed ? question.acceptedAnswers : [],
      explanation: revealed ? question.explanation : '',
      given: answer ? answer.value : '',
      isCorrect: answer ? answer.isCorrect : false,
      pending: answer ? Boolean(answer.pending) : false,
      points: answer ? answer.points : 0,
      maxPoints: answer ? answer.maxPoints : 0,
    };
  });

  return { attempt, review, autoSubmitted: auto };
}

// Leaving a quiz on purpose: the unfinished attempt is removed, so nothing is
// left half-done and starting again begins clean. An exam is different: once it
// starts it runs to the deadline, so leaving the page cannot erase it.
async function abandonAttempt(attemptId, user, guestKey) {
  const attempt = await Attempt.findById(attemptId);
  if (!attempt) throw ApiError.notFound('المحاولة دي مش موجودة');
  if (!ownsAttempt(attempt, user, guestKey)) throw ApiError.forbidden();
  if (attempt.status === 'submitted') throw ApiError.badRequest('المحاولة دي اتسلّمت خلاص');

  const quiz = await Quiz.findById(attempt.quiz);
  if (isExam(quiz)) {
    throw ApiError.badRequest('الامتحان مش بيتلغي — الوقت بيمشي والمحاولة شغالة. ارجع للصفحة وهتكمل من نفس المكان');
  }

  await attempt.deleteOne();
  return { ok: true };
}

async function myAttempts(user, query = {}) {
  const filter = { user: user._id, status: 'submitted', trial: { $ne: true } };
  if (query.subject) filter.subject = query.subject;
  return Attempt.find(filter).populate('quiz', 'title kind').sort({ submittedAt: -1 }).limit(100);
}

async function attemptDetail(attemptId, user, guestKey) {
  const attempt = await Attempt.findById(attemptId).populate('quiz', 'title kind showAnswers solutionVideoId solutionVideoUrl');
  if (!attempt) throw ApiError.notFound('المحاولة دي مش موجودة');
  const isOwner = ownsAttempt(attempt, user, guestKey);
  if (!isOwner && (!user || user.role !== 'admin')) throw ApiError.forbidden();

  const quiz = attempt.quiz;
  // a running exam paper has no review: reading it would hand out the answers
  if (isExam(quiz) && attempt.status !== 'submitted') {
    throw ApiError.badRequest('الامتحان لسه شغال — النتيجة بتظهر بعد التسليم');
  }
  const questionIds = attempt.answers.map((answer) => answer.question);
  const questions = await Question.find({ _id: { $in: questionIds } });
  const byId = new Map(questions.map((question) => [String(question._id), question]));
  const showAnswers = quiz ? quiz.showAnswers : false;

  const review = attempt.answers.map((answer) => {
    const question = byId.get(String(answer.question));
    // same rule as at submit time: while an answer waits for the teacher, the page the
    // student opens must not show the accepted answers or the explanation
    const revealed = showAnswers && !answer.pending;
    return {
      questionId: answer.question,
      text: question ? question.text : '',
      type: question ? question.type : '',
      options: question ? question.options : [],
      images: question ? question.images || [] : [],
      correctIndex: revealed && question ? question.correctIndex : null,
      correctBoolean: revealed && question ? question.correctBoolean : null,
      acceptedAnswers: revealed && question ? question.acceptedAnswers : [],
      explanation: revealed && question ? question.explanation : '',
      given: answer.value,
      isCorrect: answer.isCorrect,
      pending: Boolean(answer.pending),
      points: answer.points,
      maxPoints: answer.maxPoints,
    };
  });

  const attemptView = attempt.toObject();
  // the teacher's solution is a reward for handing the paper in: a running attempt
  // that someone opens by id must not show it
  if (attemptView.quiz) {
    const submitted = attempt.status === 'submitted';
    attemptView.quiz = {
      ...attemptView.quiz,
      solutionVideoId: submitted ? attemptView.quiz.solutionVideoId || '' : '',
      solutionVideoUrl: submitted ? attemptView.quiz.solutionVideoUrl || '' : '',
    };
  }

  return {
    attempt: { ...attemptView, autoSubmitted: Boolean(attempt.autoSubmitted) },
    review,
  };
}

module.exports = { getQuizForStudent, startAttempt, saveAnswers, submitAttempt, abandonAttempt, myAttempts, attemptDetail, isAnswerCorrect, gradeAnswer, normalizeAnswer, windowState };
