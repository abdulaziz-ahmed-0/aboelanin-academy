const Lesson = require('../models/Lesson');
const Quiz = require('../models/Quiz');
const Section = require('../models/Section');
const Subject = require('../models/Subject');
const Unit = require('../models/Unit');
const LessonProgress = require('../models/LessonProgress');
const Attempt = require('../models/Attempt');
const ApiError = require('../utils/ApiError');
const { solutionVisible, hasSolution } = require('../utils/quizVisibility');
const { lessonVideo } = require('../utils/video');

async function lessonDetail(lessonId, user) {
  const lesson = await Lesson.findById(lessonId).catch(() => null);
  if (!lesson || !lesson.isPublished) throw ApiError.notFound('الدرس ده مش موجود');

  // the lesson itself is behind an account: the catalog shows the titles, the
  // lesson page asks the visitor to register first
  if (!user) {
    throw new ApiError(401, 'سجّل حسابك تكمل — الدروس والملخصات للطلبة المسجلين', { code: 'login-required' });
  }

  // a student only opens lessons from their own grade; a missing or dangling grade is
  // refused rather than treated as "no restriction"
  if (user.role === 'student') {
    if (!user.grade) throw new ApiError(403, 'اختار صفك الأول عشان تفتح الدروس', { code: 'grade-missing' });
    const owner = await Subject.findById(lesson.subject);
    if (owner && owner.grade && String(owner.grade) !== String(user.grade)) {
      throw new ApiError(403, 'الدرس ده مش لصفك — ارجع لمواد صفك', { code: 'grade-mismatch' });
    }
  }

  let [subject, unit, section, quizzes] = await Promise.all([
    Subject.findById(lesson.subject),
    lesson.unit ? Unit.findById(lesson.unit) : null,
    lesson.section ? Section.findById(lesson.section) : null,
    // lesson-attached quizzes first; only when the lesson has none of its own do we
    // fall back to the section's quizzes. Without this, a lesson with no section
    // matched every section-less quiz in the subject (the unit exams).
    Quiz.find({ lesson: lesson._id, isPublished: true }).sort({ order: 1 }),
  ]);

  // older content attaches quizzes to the section instead of the lesson: use those
  // only when this lesson has none of its own, and never another lesson's quizzes
  if (!quizzes.length && lesson.section) {
    quizzes = await Quiz.find({
      section: lesson.section,
      $or: [{ lesson: null }, { lesson: { $exists: false } }],
      isPublished: true,
    }).sort({ order: 1 });
  }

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
  const video = lessonVideo(lesson);

  return {
    lesson: {
      id: lesson._id,
      title: lesson.title,
      description: lesson.description,
      videoProvider: video.provider,
      videoId: video.id,
      videoUrl: video.url,
      videoHash: video.hash,
      hasVideo: video.hasVideo,
      // only YouTube reports watch time back, so the other providers are marked done by hand
      tracksWatch: video.tracksWatch,
      // kept for the older screens and for the lessons saved before other providers
      youtubeId: video.provider === 'youtube' ? video.id : lesson.youtubeId,
      youtubeUrl: lesson.youtubeUrl,
      videoPending: Boolean(lesson.videoPending),
      canMarkComplete: !video.tracksWatch,
      embedUrl: video.embedUrl,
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

// A student only works on lessons from the grade they signed up for. The catalog and
// the lesson page already hide the others; this stops a direct id from writing progress
// into another grade (or marking its lesson complete).
async function assertLessonGrade(lesson, user) {
  if (!user || user.role !== 'student') return;
  if (!user.grade) throw new ApiError(403, 'اختار صفك الأول عشان تفتح الدروس', { code: 'grade-missing' });
  const subject = await Subject.findById(lesson.subject);
  if (!subject || !subject.grade) return;
  if (String(subject.grade) !== String(user.grade)) {
    throw new ApiError(403, 'الدرس ده مش لصفك — ارجع لمواد صفك', { code: 'grade-mismatch' });
  }
}

/**
 * A YouTube lesson is completed by watching 90% of it. A Facebook or Vimeo lesson has
 * no watch-time feed, and a lesson with no video at all has no player, so for both of
 * them the student marks the lesson done himself - otherwise it could never be completed
 * and his subject progress would stay short forever.
 */
async function saveProgress(lessonId, user, { watchedPercent, watchedSeconds, completed }) {
  const lesson = await Lesson.findById(lessonId).catch(() => null);
  if (!lesson) throw ApiError.notFound('الدرس ده مش موجود');
  await assertLessonGrade(lesson, user);

  const percent = Math.max(0, Math.min(100, Math.round(Number(watchedPercent) || 0)));
  const seconds = Math.max(0, Math.round(Number(watchedSeconds) || 0));
  const { tracksWatch } = lessonVideo(lesson);
  const markedDone = completed === true || completed === 'true';
  const finished = tracksWatch ? percent >= 90 : markedDone || percent >= 90;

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
  await assertLessonGrade(lesson, user);
  await LessonProgress.deleteOne({ user: user._id, lesson: lesson._id });
  return { watchedPercent: 0, watchedSeconds: 0, completed: false };
}

module.exports = { lessonDetail, saveProgress, completeLesson, resetProgress };
