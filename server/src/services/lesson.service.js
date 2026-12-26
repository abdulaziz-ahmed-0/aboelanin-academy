const Lesson = require('../models/Lesson');
const Quiz = require('../models/Quiz');
const Section = require('../models/Section');
const Subject = require('../models/Subject');
const Unit = require('../models/Unit');
const LessonProgress = require('../models/LessonProgress');
const Attempt = require('../models/Attempt');
const ApiError = require('../utils/ApiError');
const { solutionVisible, hasSolution } = require('../utils/quizVisibility');

async function lessonDetail(lessonId, user) {
  const lesson = await Lesson.findById(lessonId).catch(() => null);
  if (!lesson || !lesson.isPublished) throw ApiError.notFound('الدرس ده مش موجود');

  // the lesson itself is behind an account: the catalog shows the titles, the
  // lesson page asks the visitor to register first
  if (!user) {
    throw new ApiError(401, 'سجّل حسابك تكمل — الدروس والملخصات للطلبة المسجلين', { code: 'login-required' });
  }

  // a student only opens lessons from their own grade
  if (user.role === 'student' && user.grade) {
    const owner = await Subject.findById(lesson.subject);
    if (owner && owner.grade && String(owner.grade) !== String(user.grade)) {
      throw new ApiError(403, 'الدرس ده مش لصفك — ارجع لمواد صفك', { code: 'grade-mismatch' });
    }
  }

  const [subject, unit, section, quizzes] = await Promise.all([
    Subject.findById(lesson.subject),
    lesson.unit ? Unit.findById(lesson.unit) : null,
    lesson.section ? Section.findById(lesson.section) : null,
    Quiz.find({ $or: [{ lesson: lesson._id }, { section: lesson.section }], isPublished: true }).sort({ order: 1 }),
  ]);

  const siblings = await Lesson.find({ subject: lesson.subject, isPublished: true }).sort({ order: 1 });
  const index = siblings.findIndex((row) => String(row._id) === String(lesson._id));

  let progress = null;
  if (user) progress = await LessonProgress.findOne({ user: user._id, lesson: lesson._id });

  const attemptCounts = user
    ? await Attempt.aggregate([
        { $match: { user: user._id, quiz: { $in: quizzes.map((quiz) => quiz._id) }, status: 'submitted' } },
        { $group: { _id: '$quiz', attempts: { $sum: 1 }, best: { $max: '$percent' } } },
      ])
    : [];
  const attemptByQuiz = new Map(attemptCounts.map((row) => [String(row._id), row]));

  return {
    lesson: {
      id: lesson._id,
      title: lesson.title,
      description: lesson.description,
      youtubeId: lesson.youtubeId,
      videoPending: Boolean(lesson.videoPending),
      canMarkComplete: !lesson.youtubeId,
      youtubeUrl: lesson.youtubeUrl,
      embedUrl: lesson.embedUrl,
      pdfUrl: lesson.pdfUrl,
      pdf: lesson.pdf || null,
      resources: (lesson.resources || []).map((resource) => ({
        label: resource.label,
        url: resource.url,
        type: resource.type,
        filename: resource.filename || '',
        size: resource.size || 0,
      })),
      durationMinutes: lesson.durationMinutes,
      order: lesson.order,
    },
    breadcrumb: {
      subject: subject ? { id: subject._id, title: subject.title, slug: subject.slug, color: subject.color } : null,
      unit: unit ? { id: unit._id, title: unit.title } : null,
      section: section ? { id: section._id, title: section.title, kind: section.kind } : null,
    },
    progress: progress
      ? { watchedPercent: progress.watchedPercent, watchedSeconds: progress.watchedSeconds, completed: progress.completed }
      : { watchedPercent: 0, watchedSeconds: 0, completed: false },
    quizzes: quizzes.map((quiz) => {
      const myAttempts = attemptByQuiz.get(String(quiz._id))?.attempts || 0;
      // an exam's solution video stays off the lesson until the student hands it in
      const showSolution = solutionVisible(quiz, myAttempts);
      return {
        id: quiz._id,
        title: quiz.title,
        kind: quiz.kind,
        questionCount: (quiz.questions || []).length,
        durationMinutes: quiz.durationMinutes,
        hasSolution: showSolution && hasSolution(quiz),
        solutionVideoId: showSolution ? quiz.solutionVideoId : '',
        myAttempts,
        bestScore: attemptByQuiz.get(String(quiz._id))?.best ?? null,
      };
    }),
    prevLesson: index > 0 ? { id: siblings[index - 1]._id, title: siblings[index - 1].title } : null,
    nextLesson: index >= 0 && index < siblings.length - 1 ? { id: siblings[index + 1]._id, title: siblings[index + 1].title } : null,
  };
}

/**
 * A lesson with a video is completed by watching 90% of it. A lesson with no
 * video (the teacher marked it as coming later) has no player at all, so the
 * student marks it done himself, otherwise it could never be completed and his
 * subject progress would stay short forever.
 */
async function saveProgress(lessonId, user, { watchedPercent, watchedSeconds, completed }) {
  const lesson = await Lesson.findById(lessonId).catch(() => null);
  if (!lesson) throw ApiError.notFound('الدرس ده مش موجود');

  const percent = Math.max(0, Math.min(100, Math.round(Number(watchedPercent) || 0)));
  const seconds = Math.max(0, Math.round(Number(watchedSeconds) || 0));
  const hasVideo = Boolean(lesson.youtubeId);
  const markedDone = !hasVideo && (completed === true || completed === 'true');
  const finished = hasVideo ? percent >= 90 : markedDone || percent >= 90;

  const progress = await LessonProgress.findOneAndUpdate(
    { user: user._id, lesson: lesson._id },
    {
      $max: { watchedPercent: percent, watchedSeconds: seconds },
      $set: {
        lastWatchedAt: new Date(),
        subject: lesson.subject,
        section: lesson.section || null,
        completed: finished,
      },
    },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  return progress;
}

/** The same completion without a progress ping: used when the lesson quiz is passed. */
async function completeLesson(lessonId, userId, subjectId, sectionId) {
  return LessonProgress.findOneAndUpdate(
    { user: userId, lesson: lessonId },
    {
      $set: {
        completed: true,
        lastWatchedAt: new Date(),
        subject: subjectId,
        section: sectionId || null,
      },
    },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
}

async function resetProgress(lessonId, user) {
  const lesson = await Lesson.findById(lessonId).catch(() => null);
  if (!lesson) throw ApiError.notFound('الدرس ده مش موجود');
  await LessonProgress.deleteOne({ user: user._id, lesson: lesson._id });
  return { watchedPercent: 0, watchedSeconds: 0, completed: false };
}

module.exports = { lessonDetail, saveProgress, completeLesson, resetProgress };
