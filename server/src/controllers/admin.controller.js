const asyncHandler = require('../utils/asyncHandler');
const passwordReset = require('../services/passwordReset.service');
const ApiError = require('../utils/ApiError');
const slugify = require('../utils/slugify');
const { youtubeId } = require('../utils/youtube');
const { parseVideo, UNSUPPORTED_VIDEO_MESSAGE } = require('../utils/video');
const Grade = require('../models/Grade');
const Subject = require('../models/Subject');
const Unit = require('../models/Unit');
const Section = require('../models/Section');
const Lesson = require('../models/Lesson');
const Question = require('../models/Question');
const Quiz = require('../models/Quiz');
const Attempt = require('../models/Attempt');
const crypto = require('crypto');
const User = require('../models/User');
const LessonProgress = require('../models/LessonProgress');
const ParentLink = require('../models/ParentLink');
const PasswordReset = require('../models/PasswordReset');
const uploads = require('../services/upload.service');
const questionImport = require('../services/questionImport');

const MODELS = { grades: Grade, subjects: Subject, units: Unit, sections: Section, lessons: Lesson, questions: Question, quizzes: Quiz };

function modelFor(resource) {
  const model = MODELS[resource];
  if (!model) throw ApiError.notFound('القسم ده مش موجود');
  return model;
}

function prepare(resource, body) {
  const payload = { ...body };

  if (resource === 'lessons') {
    // one link from YouTube, Facebook or Vimeo: the provider, the id and the link are
    // stored together, and the legacy youtube pair follows a YouTube link only
    const videoTouched = ['videoUrl', 'youtubeUrl', 'videoId', 'youtubeId'].some((key) => payload[key] !== undefined);
    if (videoTouched) {
      const link = [payload.videoUrl, payload.youtubeUrl, payload.videoId, payload.youtubeId]
        .map((value) => String(value || '').trim())
        .find((value) => value) || '';
      const parsed = parseVideo(link);
      if (link && !parsed.provider) throw ApiError.badRequest(UNSUPPORTED_VIDEO_MESSAGE);
      payload.videoUrl = parsed.url;
      payload.videoProvider = parsed.provider;
      payload.videoId = parsed.id;
      payload.videoHash = parsed.hash;
      payload.youtubeUrl = parsed.provider === 'youtube' ? parsed.url : '';
      payload.youtubeId = parsed.provider === 'youtube' ? parsed.id : '';
    }
    if (Array.isArray(payload.resources)) {
      payload.resources = payload.resources
        .filter((entry) => entry && String(entry.url || '').trim())
        .map((entry) => ({
          label: String(entry.label || '').trim(),
          url: String(entry.url).trim(),
          type: ['link', 'image', 'pdf'].includes(entry.type) ? entry.type : 'link',
          filename: String(entry.filename || '').slice(0, 200),
          size: Math.max(0, Number(entry.size) || 0),
        }));
      // these links are rendered as href for students: a javascript: link would run in
      // the page, so only real web addresses are kept
      if (payload.resources.some((entry) => !/^https?:\/\//i.test(entry.url))) {
        throw ApiError.badRequest('روابط المواد لازم تبدأ بـ http أو https');
      }
    }
    if (payload.pdfUrl !== undefined) {
      const memoLink = String(payload.pdfUrl || '').trim();
      if (memoLink && !/^https?:\/\//i.test(memoLink)) throw ApiError.badRequest('رابط المذكرة لازم يبدأ بـ http أو https');
      payload.pdfUrl = memoLink;
    }
    if (payload.pdf !== undefined) {
      const memo = payload.pdf;
      if (!memo || !String(memo.url || '').trim()) {
        payload.pdf = null;
      } else {
        const url = String(memo.url).trim();
        if (!/^https?:\/\//i.test(url)) throw ApiError.badRequest('رابط الملف لازم يبدأ بـ https');
        payload.pdf = {
          url,
          filename: String(memo.filename || '').slice(0, 200),
          size: Math.max(0, Number(memo.size) || 0),
          contentType: String(memo.contentType || '').slice(0, 120),
          uploadedAt: new Date(),
        };
      }
    }
    ['durationMinutes', 'order'].forEach((key) => {
      if (payload[key] !== undefined && payload[key] !== '') payload[key] = Number(payload[key]);
    });
  }

  if (resource === 'quizzes') {
    if (payload.solutionVideoUrl !== undefined || payload.solutionVideoId !== undefined) {
      payload.solutionVideoId = youtubeId(payload.solutionVideoUrl || payload.solutionVideoId);
    }
    ['durationMinutes', 'attemptsAllowed', 'order'].forEach((key) => {
      if (payload[key] !== undefined && payload[key] !== '') payload[key] = Number(payload[key]);
    });
    if (Array.isArray(payload.questions)) {
      payload.questions = payload.questions
        .filter((entry) => entry && entry.question)
        .map((entry, index) => ({ question: entry.question, points: Number(entry.points) || 1, order: entry.order ?? index }));
    }
    ['windowFrom', 'windowTo'].forEach((key) => {
      if (payload[key] === '') payload[key] = null;
    });
  }

  if (resource === 'questions') {
    if (payload.images !== undefined) {
      const list = Array.isArray(payload.images) ? payload.images : [];
      payload.images = list
        .map((url) => String(url || '').trim())
        .filter((url) => /^https?:\/\//i.test(url))
        .slice(0, 4);
    }
    if (payload.type === 'truefalse') {
      payload.options = ['صح', 'غلط'];
      payload.correctIndex = null;
      payload.acceptedAnswers = [];
    }
    if (payload.type === 'mcq') {
      payload.correctBoolean = null;
      payload.acceptedAnswers = [];
      if (payload.correctIndex !== undefined) payload.correctIndex = Number(payload.correctIndex);
    }
    if (payload.type === 'fill') {
      payload.correctIndex = null;
      payload.correctBoolean = null;
      if (typeof payload.acceptedAnswers === 'string') {
        payload.acceptedAnswers = payload.acceptedAnswers.split(',').map((value) => value.trim()).filter(Boolean);
      }
    }
  }

  if (resource === 'grades' && payload.title && !payload.slug) payload.slug = slugify(payload.title);
  if (resource === 'subjects' && payload.title && !payload.slug) payload.slug = slugify(`${payload.title}-${payload.grade || ''}`);
  if (payload.order !== undefined && payload.order !== '') payload.order = Number(payload.order);

  return payload;
}

function list(resource, query) {
  return asyncHandler(async (req, res) => {
    const model = modelFor(resource);
    const filter = {};
    ['subject', 'unit', 'section', 'lesson', 'kind', 'type'].forEach((key) => {
      if (req.query[key]) filter[key] = req.query[key];
    });

    // a grade is not stored on the lesson, so filter through its subjects
    if (req.query.grade) {
      const subjects = await Subject.find({ grade: req.query.grade }).distinct('_id');
      filter.subject = { $in: subjects };
    }

    if (req.query.q) {
      const rx = new RegExp(String(req.query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ title: rx }, { description: rx }, { youtubeId: rx }, { videoUrl: rx }];
    }

    const items = await model
      .find(filter)
      .sort({ order: 1, createdAt: -1 })
      .limit(Number(req.query.limit) || 300)
      .populate(resource === 'lessons' ? 'subject' : '');
    res.json({ items });
  });
}

// The lesson editor: one call returns the lesson, where it sits, its quizzes and the
// question counts, so the teacher edits everything about a lesson in one place.
const lessonEditor = asyncHandler(async (req, res) => {
  const lesson = await Lesson.findById(req.params.id);
  if (!lesson) throw ApiError.notFound('الدرس ده مش موجود');

  const subject = await Subject.findById(lesson.subject).populate('grade');
  const unit = lesson.unit ? await Unit.findById(lesson.unit) : null;
  const section = lesson.section ? await Section.findById(lesson.section) : null;
  const quizzes = await Quiz.find({ lesson: lesson._id }).sort({ order: 1 });

  const siblings = await Lesson.find({ subject: lesson.subject }).sort({ order: 1 });

  res.json({
    lesson,
    subject: subject
      ? { id: subject._id, title: subject.title, color: subject.color, grade: subject.grade ? { id: subject.grade._id, title: subject.grade.title } : null }
      : null,
    unit: unit ? { id: unit._id, title: unit.title } : null,
    section: section ? { id: section._id, title: section.title, kind: section.kind } : null,
    quizzes: quizzes.map((quiz) => ({
      id: quiz._id,
      title: quiz.title,
      kind: quiz.kind,
      questionCount: (quiz.questions || []).length,
      durationMinutes: quiz.durationMinutes,
      solutionVideoId: quiz.solutionVideoId,
      solutionNote: quiz.solutionNote,
      isPublished: quiz.isPublished,
    })),
    position: {
      index: siblings.findIndex((row) => String(row._id) === String(lesson._id)) + 1,
      total: siblings.length,
    },
  });
});

// Drag-to-reorder: the client sends the ids in the order the teacher dropped them.
const reorder = asyncHandler(async (req, res) => {
  const { orderedIds, subject, section } = req.body;
  if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
    throw ApiError.badRequest('ابعت ترتيب الدروس');
  }
  if (!subject) throw ApiError.badRequest('اختار المادة');

  await Promise.all(
    orderedIds.map((id, index) => {
      const update = { $set: { order: index } };
      if (section) update.$set.section = section;
      return Lesson.updateOne({ _id: id, subject }, update);
    })
  );

  const items = await Lesson.find({ subject }).sort({ order: 1 });
  res.json({ items });
});

// A unit is created together with one section, so the lesson editor never opens
// on an empty section dropdown and the teacher can file a lesson immediately.
const createUnit = asyncHandler(async (req, res) => {
  const { title, description, subject, order } = req.body;
  if (!title || String(title).trim().length < 2) throw ApiError.badRequest('اسم الوحدة مطلوب');
  if (!subject) throw ApiError.badRequest('اختار المادة');
  const unit = await Unit.create({
    title: String(title).trim(),
    description: description || '',
    subject,
    order: Number.isFinite(Number(order)) ? Number(order) : 0,
  });
  const section = await Section.create({
    title: 'دروس الوحدة',
    kind: 'week',
    subject,
    unit: unit._id,
    order: 0,
  });
  res.status(201).json({ item: unit, section });
});

// Deleting a unit must never quietly take lessons with it. The first call reports
// how many lessons are inside; the caller then either moves them or asks for them
// to be deleted, and only that second call removes the unit.
const removeUnit = asyncHandler(async (req, res) => {
  const unit = await Unit.findById(req.params.id);
  if (!unit) throw ApiError.notFound('الوحدة دي مش موجودة');
  const lessons = await Lesson.find({ unit: unit._id }).select('_id title');
  const mode = String(req.query.lessons || '');
  if (lessons.length && mode !== 'delete' && mode !== 'move') {
    return res.status(409).json({
      error: { message: `الوحدة فيها ${lessons.length} درس. قول هنعمل فيهم إيه.`, lessons: lessons.length },
      lessons: lessons.map((lesson) => ({ id: lesson._id, title: lesson.title })),
      needsDecision: true,
    });
  }
  if (mode === 'move') {
    const target = await Unit.findById(req.query.target);
    if (!target) throw ApiError.badRequest('اختار وحدة تنقلها لها');
    let targetSection = await Section.findOne({ unit: target._id }).sort({ order: 1 });
    if (!targetSection) {
      targetSection = await Section.create({ title: 'دروس الوحدة', kind: 'week', subject: target.subject, unit: target._id, order: 0 });
    }
    await Lesson.updateMany({ unit: unit._id }, { $set: { unit: target._id, section: targetSection._id } });
    await Quiz.updateMany({ unit: unit._id }, { $set: { unit: target._id, section: targetSection._id } });
  }
  if (mode === 'delete') {
    const ids = lessons.map((lesson) => lesson._id);
    const quizzes = await Quiz.find({ unit: unit._id }).distinct('_id');
    await Attempt.deleteMany({ quiz: { $in: quizzes } });
    await Quiz.deleteMany({ _id: { $in: quizzes } });
    await LessonProgress.deleteMany({ lesson: { $in: ids } });
    await Lesson.deleteMany({ _id: { $in: ids } });
  }
  await Section.deleteMany({ unit: unit._id });
  await unit.deleteOne();
  res.json({ ok: true });
});

// The order the teacher sets is the order students see.
const reorderUnits = asyncHandler(async (req, res) => {
  const ids = Array.isArray(req.body.ids) ? req.body.ids : [];
  await Promise.all(ids.map((id, index) => Unit.updateOne({ _id: id }, { $set: { order: index } })));
  res.json({ ok: true, count: ids.length });
});

function create(resource) {
  return asyncHandler(async (req, res) => {
    const model = modelFor(resource);
    const payload = prepare(resource, req.body);
    const doc = await model.create(payload);
    res.status(201).json({ item: doc });
  });
}

function update(resource) {
  return asyncHandler(async (req, res) => {
    const model = modelFor(resource);
    const doc = await model.findById(req.params.id);
    if (!doc) throw ApiError.notFound('العنصر ده مش موجود');
    // a lesson's files live in Blob storage: replacing or removing one leaves the old
    // file behind unless it is deleted here, and it would keep costing space
    const blobsBefore = resource === 'lessons' ? uploads.lessonBlobUrls(doc) : [];
    Object.assign(doc, prepare(resource, req.body));
    await doc.save();
    if (resource === 'lessons') {
      await uploads.deleteDroppedBlobs(blobsBefore, uploads.lessonBlobUrls(doc));
    }
    res.json({ item: doc });
  });
}

function remove(resource) {
  return asyncHandler(async (req, res) => {
    const model = modelFor(resource);
    const doc = await model.findById(req.params.id);
    if (!doc) throw ApiError.notFound('العنصر ده مش موجود');
    if (resource === 'lessons') {
      await Quiz.updateMany({ lesson: doc._id }, { $set: { lesson: null } });
      await LessonProgress.deleteMany({ lesson: doc._id });
      // the lesson is going away, so its uploaded files go with it
      await uploads.deleteDroppedBlobs(uploads.lessonBlobUrls(doc), []);
    }
    if (resource === 'quizzes') {
      await Attempt.deleteMany({ quiz: doc._id });
    }
    if (resource === 'questions') {
      await Quiz.updateMany({}, { $pull: { questions: { question: doc._id } } });
    }
    if (resource === 'units' || resource === 'subjects') {
      const lessons = await Lesson.find(resource === 'units' ? { unit: doc._id } : { subject: doc._id });
      await Quiz.deleteMany({ _id: { $in: await Quiz.find(resource === 'units' ? { unit: doc._id } : { subject: doc._id }).distinct('_id') } });
      await LessonProgress.deleteMany({ lesson: { $in: lessons.map((lesson) => lesson._id) } });
      await Lesson.deleteMany({ _id: { $in: lessons.map((lesson) => lesson._id) } });
    }
    await doc.deleteOne();
    res.json({ ok: true });
  });
}

const stats = asyncHandler(async (req, res) => {
  const [students, lessons, questions, quizzes, attempts, recentStudents, topMissed] = await Promise.all([
    User.countDocuments({ role: 'student' }),
    Lesson.countDocuments({ isPublished: true }),
    Question.countDocuments({ isPublished: true }),
    Quiz.countDocuments({ isPublished: true }),
    Attempt.countDocuments({ status: 'submitted', trial: { $ne: true } }),
    User.find({ role: 'student' }).sort({ createdAt: -1 }).limit(6).select('name email createdAt grade'),
    Question.find({ timesAnswered: { $gte: 5 } })
      .sort({ timesCorrect: 1 })
      .limit(6)
      .select('text type timesAnswered timesCorrect subject'),
  ]);

  const averageScore = await Attempt.aggregate([
    { $match: { status: 'submitted', trial: { $ne: true } } },
    { $group: { _id: null, avg: { $avg: '$percent' } } },
  ]);

  const watched = await LessonProgress.countDocuments({ completed: true });

  res.json({
    students,
    lessons,
    questions,
    quizzes,
    attempts,
    averageScore: averageScore.length ? Math.round(averageScore[0].avg) : null,
    completedLessons: watched,
    recentStudents,
    hardestQuestions: topMissed.map((question) => ({
      id: question._id,
      text: question.text,
      type: question.type,
      timesAnswered: question.timesAnswered,
      percentCorrect: question.timesAnswered ? Math.round((question.timesCorrect / question.timesAnswered) * 100) : 0,
    })),
  });
});

const students = asyncHandler(async (req, res) => {
  const filter = { role: 'student' };
  if (req.query.q) {
    const term = String(req.query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').slice(0, 80);
    filter.$or = [{ name: new RegExp(term, 'i') }, { email: new RegExp(term, 'i') }, { phone: new RegExp(term, 'i') }];
  }
  const items = await User.find(filter).sort({ createdAt: -1 }).limit(200).populate('grade', 'title');
  const ids = items.map((user) => user._id);
  const [progressCounts, attemptStats] = await Promise.all([
    LessonProgress.aggregate([
      { $match: { user: { $in: ids }, completed: true } },
      { $group: { _id: '$user', completed: { $sum: 1 } } },
    ]),
    Attempt.aggregate([
      { $match: { user: { $in: ids }, status: 'submitted', trial: { $ne: true } } },
      { $group: { _id: '$user', attempts: { $sum: 1 }, avg: { $avg: '$percent' } } },
    ]),
  ]);
  const progressByUser = new Map(progressCounts.map((row) => [String(row._id), row.completed]));
  const attemptsByUser = new Map(attemptStats.map((row) => [String(row._id), row]));

  res.json({
    items: items.map((user) => ({
      id: user._id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      grade: user.grade ? user.grade.title : '',
      createdAt: user.createdAt,
      completedLessons: progressByUser.get(String(user._id)) || 0,
      attempts: attemptsByUser.get(String(user._id))?.attempts || 0,
      averageScore: attemptsByUser.get(String(user._id)) ? Math.round(attemptsByUser.get(String(user._id)).avg) : null,
      isActive: user.isActive,
      mustChangePassword: Boolean(user.mustChangePassword),
    })),
  });
});

const TEMP_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

/** A random password that is easy to read out loud and passes every password rule. */
function makeTempPassword(length = 12) {
  let out = '';
  while (out.length < length) {
    const byte = crypto.randomBytes(1)[0];
    // reject the tail that would bias the last characters of the alphabet
    if (byte < 256 - (256 % TEMP_ALPHABET.length)) out += TEMP_ALPHABET[byte % TEMP_ALPHABET.length];
  }
  const chars = out.split('');
  if (!/[0-9]/.test(out)) chars[0] = String(crypto.randomInt(2, 10));
  if (!/[A-Z]/.test(out)) chars[1] = 'ABCDEFGHJKLMNPQRSTUVWXYZ'[crypto.randomInt(0, 24)];
  return chars.join('');
}

// A temporary password for the case the student has no working inbox. Shown to the
// teacher once, never stored in the clear, and the account can only change it.
const tempPassword = asyncHandler(async (req, res) => {
  const student = await User.findOne({ _id: req.params.id, role: 'student' });
  if (!student) throw ApiError.notFound('الطالب ده مش موجود');

  const password = makeTempPassword();
  await student.setPassword(password);
  student.mustChangePassword = true;
  student.failedLogins = 0;
  student.lockUntil = null;
  // ends every open session and cancels any reset link that was already sent
  student.passwordChangedAt = new Date();
  await student.save();
  await passwordReset.revokeAll(student._id);

  res.json({ password, student: student.toPublic() });
});

const updateStudent = asyncHandler(async (req, res) => {
  const student = await User.findOne({ _id: req.params.id, role: 'student' });
  if (!student) throw ApiError.notFound('الطالب ده مش موجود');
  const { gradeSlug, isActive } = req.body;
  if (gradeSlug) {
    const grade = await Grade.findOne({ slug: gradeSlug });
    if (!grade) throw ApiError.badRequest('الصف مش صحيح');
    student.grade = grade._id;
  }
  if (isActive !== undefined) student.isActive = Boolean(isActive);
  await student.save();
  res.json({ student: student.toPublic() });
});

/**
 * Deleting a student removes the account and everything that belonged to it, so no
 * orphan records are left behind. An admin account is never deleted from here: the
 * route is for students, and losing the only admin would lock the platform.
 */
const deleteStudent = asyncHandler(async (req, res) => {
  const student = await User.findById(req.params.id).select('role name email');
  if (!student) throw ApiError.notFound('الطالب ده مش موجود');
  if (student.role !== 'student') {
    throw ApiError.badRequest('ده حساب مستر مش طالب — الحسابات دي مش بتتمسح من هنا');
  }

  const [attempts, progress, links, resets] = await Promise.all([
    Attempt.deleteMany({ user: student._id }),
    LessonProgress.deleteMany({ user: student._id }),
    ParentLink.deleteMany({ student: student._id }),
    PasswordReset.deleteMany({ user: student._id }),
  ]);
  await User.deleteOne({ _id: student._id, role: 'student' });

  res.json({
    ok: true,
    deleted: {
      student: { id: student._id, name: student.name, email: student.email },
      attempts: attempts.deletedCount || 0,
      progress: progress.deletedCount || 0,
      parentLinks: links.deletedCount || 0,
      passwordResets: resets.deletedCount || 0,
    },
  });
});

const quizResults = asyncHandler(async (req, res) => {
  const attempts = await Attempt.find({ quiz: req.params.id, status: 'submitted', trial: { $ne: true }, user: { $ne: null } })
    .populate('user', 'name email')
    .sort({ percent: -1 })
    .limit(200);
  const quiz = await Quiz.findById(req.params.id);
  if (!quiz) throw ApiError.notFound('الكويز ده مش موجود');
  const average = attempts.length ? Math.round(attempts.reduce((sum, row) => sum + row.percent, 0) / attempts.length) : null;
  res.json({
    quiz: { id: quiz._id, title: quiz.title, kind: quiz.kind, questionCount: (quiz.questions || []).length },
    average,
    items: attempts.map((attempt) => ({
      id: attempt._id,
      student: attempt.user ? attempt.user.name : '—',
      email: attempt.user ? attempt.user.email : '',
      percent: attempt.percent,
      score: attempt.score,
      totalPoints: attempt.totalPoints,
      submittedAt: attempt.submittedAt,
      secondsSpent: attempt.secondsSpent,
      autoSubmitted: Boolean(attempt.autoSubmitted),
    })),
  });
});


// Answers waiting for the teacher: fill answers the grader could not match.
const pendingReviews = asyncHandler(async (req, res) => {
  const attempts = await Attempt.find({ status: 'submitted', needsReview: true, trial: { $ne: true }, user: { $ne: null } })
    .populate('user', 'name email')
    .populate('quiz', 'title kind')
    .sort({ submittedAt: 1 })
    .limit(200);
  const questionIds = attempts.flatMap((attempt) => attempt.answers.filter((row) => row.pending).map((row) => row.question));
  const questions = await Question.find({ _id: { $in: questionIds } }).select('text type acceptedAnswers explanation points');
  const byId = new Map(questions.map((question) => [String(question._id), question]));
  const items = [];
  for (const attempt of attempts) {
    for (const row of attempt.answers) {
      if (!row.pending) continue;
      const question = byId.get(String(row.question));
      items.push({
        attemptId: attempt._id,
        student: attempt.user ? attempt.user.name : '—',
        email: attempt.user ? attempt.user.email : '',
        quiz: attempt.quiz ? attempt.quiz.title : '—',
        submittedAt: attempt.submittedAt,
        questionId: row.question,
        question: question ? question.text : '—',
        given: row.value,
        accepted: question ? question.acceptedAnswers || [] : [],
        maxPoints: row.maxPoints,
        points: row.points,
      });
    }
  }
  res.json({ count: items.length, items });
});

// The teacher decides one pending answer: right (with its points) or wrong.
const reviewAnswer = asyncHandler(async (req, res) => {
  const { questionId, isCorrect, points } = req.body;
  const attempt = await Attempt.findById(req.params.id);
  if (!attempt) throw ApiError.notFound('المحاولة دي مش موجودة');
  const row = attempt.answers.find((answer) => String(answer.question) === String(questionId));
  if (!row) throw ApiError.badRequest('الإجابة دي مش موجودة في المحاولة');
  if (!row.pending) throw ApiError.badRequest('الإجابة دي اتصححت خلاص');

  const decidedPoints = isCorrect ? Math.max(0, Math.min(Number(points) || row.maxPoints, row.maxPoints)) : 0;
  row.pending = false;
  row.isCorrect = Boolean(isCorrect);
  row.points = decidedPoints;
  row.reviewedAt = new Date();
  row.reviewedBy = req.user ? req.user._id : null;

  attempt.pendingCount = attempt.answers.filter((answer) => answer.pending).length;
  attempt.needsReview = attempt.pendingCount > 0;
  attempt.score = attempt.answers.reduce((sum, answer) => sum + (answer.points || 0), 0);
  attempt.totalPoints = attempt.answers.reduce((sum, answer) => sum + (answer.maxPoints || 0), 0);
  attempt.percent = attempt.totalPoints ? Math.round((attempt.score / attempt.totalPoints) * 100) : 0;
  await attempt.save();

  await Question.updateOne({ _id: row.question }, isCorrect ? { $inc: { timesAnswered: 1, timesCorrect: 1 } } : { $inc: { timesAnswered: 1 } });

  res.json({
    ok: true,
    attempt: {
      id: attempt._id,
      score: attempt.score,
      totalPoints: attempt.totalPoints,
      percent: attempt.percent,
      needsReview: attempt.needsReview,
      pendingCount: attempt.pendingCount,
    },
  });
});

const questionReport = asyncHandler(async (req, res) => {
  const question = await Question.findById(req.params.id);
  if (!question) throw ApiError.notFound('السؤال ده مش موجود');
  res.json({
    question,
    percentCorrect: question.timesAnswered ? Math.round((question.timesCorrect / question.timesAnswered) * 100) : null,
  });
});

const uploadStatus = asyncHandler(async (req, res) => {
  res.json({
    configured: uploads.configured(),
    maxSizeMb: uploads.MAX_MB,
    allowedTypes: uploads.ALLOWED_TYPES,
  });
});

const uploadToken = asyncHandler(async (req, res) => {
  if (!uploads.configured()) {
    throw ApiError.badRequest('الرفع مش مفعّل على السيرفر ده — استخدم خانة اللينك');
  }
  try {
    const result = await uploads.handleUploadRequest({
      body: req.body || {},
      request: req,
      adminId: String(req.user._id),
    });
    res.json(result);
  } catch (error) {
    // the SDK speaks English: the teacher gets one Arabic sentence, we keep the rest
    console.error('[upload]', error && (error.stack || error.message || error));
    throw ApiError.badRequest(uploads.arabicUploadError(error));
  }
});

const questionTemplate = asyncHandler(async (req, res) => {
  const format = String(req.query.format || 'xlsx').toLowerCase();
  if (format === 'csv') {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="questions-template.csv"');
    res.send(questionImport.buildTemplateCsv());
    return;
  }
  const buffer = questionImport.buildTemplateBuffer();
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="questions-template.xlsx"');
  res.send(buffer);
});

const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

const questionImportPreview = asyncHandler(async (req, res) => {
  const { kind, filename, base64, text } = req.body || {};
  let rows = [];
  let skipped = 0;
  let note = '';

  if (kind === 'text') {
    rows = questionImport.parsePastedText(text);
    if (!rows.length) throw ApiError.badRequest('مفيش أسئلة واضحة في النص ده');
  } else {
    if (!base64) throw ApiError.badRequest('ارفع ملف التمبلت الأول');
    const buffer = Buffer.from(String(base64), 'base64');
    if (!buffer.length) throw ApiError.badRequest('الملف فاضي');
    if (buffer.length > MAX_IMPORT_BYTES) throw ApiError.badRequest('الملف أكبر من 2 ميجا — قسّمه على ملفين');
    const name = String(filename || '');
    if (!/\.(xlsx|xls|csv)$/i.test(name)) {
      throw ApiError.badRequest('الملف لازم يكون Excel أو CSV');
    }
    const parsed = questionImport.rowsFromSheet(buffer);
    if (parsed.headerMissing) {
      throw ApiError.badRequest('مش لاقي عمود «السؤال» في الملف — نزّل التمبلت واملا فيه');
    }
    rows = parsed.rows;
    skipped = parsed.skipped;
    note = parsed.sheetName ? `اتقري من شيت «${parsed.sheetName}»` : '';
    if (!rows.length) throw ApiError.badRequest('الملف مفيهوش صفوف أسئلة');
  }

  const checked = questionImport.validateRows(rows);
  res.json({
    rows: checked,
    summary: questionImport.summaryOf(checked),
    skipped,
    note,
  });
});

const bulkCreateQuestions = asyncHandler(async (req, res) => {
  const { subject, lesson, rows } = req.body || {};
  if (!subject) throw ApiError.badRequest('اختار المادة الأول');
  if (!Array.isArray(rows) || !rows.length) throw ApiError.badRequest('مفيش أسئلة جاهزة للحفظ');

  const checked = questionImport.validateRows(rows);
  const valid = checked.filter((row) => row.ok);
  const failed = checked
    .filter((row) => !row.ok)
    .map((row) => ({ index: row.index, source: row.source, errors: row.errors }));

  if (!valid.length) {
    throw ApiError.badRequest('مفيش صف سليم جاهز للحفظ — صلّح الأخطاء الأول', failed);
  }

  const documents = valid.map((row) => ({
    subject,
    lesson: lesson || null,
    type: row.type,
    text: row.text,
    options: row.type === 'mcq' ? row.options : row.type === 'truefalse' ? ['صح', 'غلط'] : [],
    correctIndex: row.type === 'mcq' ? row.correctIndex : null,
    correctBoolean: row.type === 'truefalse' ? row.correctBoolean : null,
    acceptedAnswers: row.type === 'fill' ? row.acceptedAnswers : [],
    images: row.images || [],
    explanation: row.explanation,
    difficulty: row.difficulty,
    points: row.points,
    isPublished: true,
  }));

  const inserted = await Question.insertMany(documents);
  res.status(201).json({
    added: inserted.length,
    failed,
    items: inserted.map((question) => ({
      _id: question._id,
      type: question.type,
      text: question.text,
      difficulty: question.difficulty,
      points: question.points,
    })),
  });
});

module.exports = {
  uploadStatus,
  uploadToken,
  questionTemplate,
  questionImportPreview,
  bulkCreateQuestions,
  lessonEditor,
  reorder,
  stats,
  students,
  updateStudent,
  deleteStudent,
  tempPassword,
  quizResults,
  pendingReviews,
  reviewAnswer,
  questionReport,
  listGrades: list('grades'),
  createUnit,
  removeUnit,
  reorderUnits,
  createGrade: create('grades'),
  updateGrade: update('grades'),
  deleteGrade: remove('grades'),
  listSubjects: list('subjects'),
  createSubject: create('subjects'),
  updateSubject: update('subjects'),
  deleteSubject: remove('subjects'),
  listUnits: list('units'),
  updateUnit: update('units'),
  deleteUnit: remove('units'),
  listSections: list('sections'),
  createSection: create('sections'),
  updateSection: update('sections'),
  deleteSection: remove('sections'),
  listLessons: list('lessons'),
  createLesson: create('lessons'),
  updateLesson: update('lessons'),
  deleteLesson: remove('lessons'),
  listQuestions: list('questions'),
  createQuestion: create('questions'),
  updateQuestion: update('questions'),
  deleteQuestion: remove('questions'),
  listQuizzes: list('quizzes'),
  createQuiz: create('quizzes'),
  updateQuiz: update('quizzes'),
  deleteQuiz: remove('quizzes'),
};
