const Subject = require('../models/Subject');
const Unit = require('../models/Unit');
const Section = require('../models/Section');
const Lesson = require('../models/Lesson');
const Quiz = require('../models/Quiz');
const LessonProgress = require('../models/LessonProgress');
const Attempt = require('../models/Attempt');
const ApiError = require('../utils/ApiError');
const { solutionVisible, hasSolution } = require('../utils/quizVisibility');
const { lessonVideo } = require('../utils/video');

// Attempt summaries per quiz for one student: how many, best, average.
async function attemptSummary(userId, quizIds) {
  if (!userId || quizIds.length === 0) return new Map();
  const rows = await Attempt.aggregate([
    { $match: { user: userId, quiz: { $in: quizIds }, status: 'submitted' } },
    {
      $group: {
        _id: '$quiz',
        attempts: { $sum: 1 },
        best: { $max: '$percent' },
        average: { $avg: '$percent' },
        lastAt: { $max: '$submittedAt' },
      },
    },
  ]);
  return new Map(
    rows.map((row) => [
      String(row._id),
      { attempts: row.attempts, best: Math.round(row.best), average: Math.round(row.average), lastAt: row.lastAt },
    ])
  );
}

function quizCard(quiz, summary) {
  // an exam's solution video stays off the listing until the student hands it in
  const showSolution = solutionVisible(quiz, summary ? summary.attempts : 0);
  return {
    id: quiz._id,
    title: quiz.title,
    kind: quiz.kind,
    description: quiz.description,
    questionCount: (quiz.questions || []).length,
    durationMinutes: quiz.durationMinutes,
    attemptsAllowed: quiz.attemptsAllowed,
    solutionVideoId: showSolution ? quiz.solutionVideoId || '' : '',
    solutionVideoUrl: showSolution ? quiz.solutionVideoUrl || '' : '',
    hasSolution: showSolution && hasSolution(quiz),
    windowFrom: quiz.windowFrom,
    windowTo: quiz.windowTo,
    isFreeForAll: quiz.isFreeForAll,
    myAttempts: summary ? summary.attempts : 0,
    bestScore: summary ? summary.best : null,
    averageScore: summary ? summary.average : null,
    lastAttemptAt: summary ? summary.lastAt : null,
  };
}

async function subjectDetail(slug, user) {
  const subject = await Subject.findOne({ slug, isPublished: true });
  if (!subject) throw ApiError.notFound('المادة دي مش موجودة');

  // a student only opens subjects from their own grade; a missing grade is refused
  if (user && user.role === 'student' && !user.grade) {
    throw new ApiError(403, 'اختار صفك الأول عشان تفتح المواد', { code: 'grade-missing' });
  }
  if (user && user.role === 'student' && String(subject.grade) !== String(user.grade)) {
    throw new ApiError(403, 'المادة دي مش لصفك — ارجع لمواد صفك', { code: 'grade-mismatch' });
  }

  const [units, sections, lessons, quizzes] = await Promise.all([
    Unit.find({ subject: subject._id }).sort({ order: 1 }),
    Section.find({ subject: subject._id }).sort({ order: 1 }),
    Lesson.find({ subject: subject._id, isPublished: true }).sort({ order: 1 }),
    // the free trial exam is its own card on the home page, never a subject's exam
    Quiz.find({ subject: subject._id, isPublished: true, isFreeForAll: { $ne: true } }).sort({ order: 1 }),
  ]);

  const quizIds = quizzes.map((quiz) => quiz._id);
  const lessonIds = lessons.map((lesson) => lesson._id);

  const [summaries, progressRows] = await Promise.all([
    attemptSummary(user ? user._id : null, quizIds),
    user ? LessonProgress.find({ user: user._id, lesson: { $in: lessonIds } }) : Promise.resolve([]),
  ]);

  const progressByLesson = new Map(progressRows.map((row) => [String(row.lesson), row]));

  const lessonPayload = (lesson) => {
    const progress = progressByLesson.get(String(lesson._id));
    const video = lessonVideo(lesson);
    return {
      id: lesson._id,
      title: lesson.title,
      description: lesson.description,
      videoProvider: video.provider,
      hasVideo: video.hasVideo,
      youtubeId: lesson.youtubeId,
      videoPending: Boolean(lesson.videoPending),
      pdfUrl: lesson.pdfUrl,
      durationMinutes: lesson.durationMinutes,
      order: lesson.order,
      section: lesson.section,
      watchedPercent: progress ? progress.watchedPercent : 0,
      completed: progress ? progress.completed : false,
    };
  };

  const unitsPayload = units.map((unit) => {
    const unitSections = sections
      .filter((section) => String(section.unit) === String(unit._id))
      .map((section) => {
        const sectionLessons = lessons.filter((lesson) => String(lesson.section) === String(section._id));
        const sectionQuizzes = quizzes.filter((quiz) => String(quiz.section) === String(section._id));
        const watched = sectionLessons.filter((lesson) => {
          const progress = progressByLesson.get(String(lesson._id));
          return progress && progress.completed;
        }).length;
        return {
          id: section._id,
          kind: section.kind,
          title: section.title,
          description: section.description,
          order: section.order,
          lessonCount: sectionLessons.length,
          watchedCount: watched,
          percent: sectionLessons.length ? Math.round((watched / sectionLessons.length) * 100) : 0,
          lessons: sectionLessons.map(lessonPayload),
          quizzes: sectionQuizzes.map((quiz) => quizCard(quiz, summaries.get(String(quiz._id)))),
        };
      });

    const unitLessons = lessons.filter((lesson) => String(lesson.unit) === String(unit._id));
    const watched = unitLessons.filter((lesson) => {
      const progress = progressByLesson.get(String(lesson._id));
      return progress && progress.completed;
    }).length;

    return {
      id: unit._id,
      title: unit.title,
      description: unit.description,
      order: unit.order,
      term: unit.term,
      lessonCount: unitLessons.length,
      watchedCount: watched,
      percent: unitLessons.length ? Math.round((watched / unitLessons.length) * 100) : 0,
      sections: unitSections,
    };
  });

  // anything not attached to a unit still has to show up somewhere
  const orphanLessons = lessons.filter((lesson) => !lesson.unit);
  const totalLessons = lessons.length;
  const totalWatched = lessons.filter((lesson) => {
    const progress = progressByLesson.get(String(lesson._id));
    return progress && progress.completed;
  }).length;

  return {
    subject: {
      id: subject._id,
      slug: subject.slug,
      title: subject.title,
      color: subject.color,
      description: subject.description,
      grade: subject.grade,
    },
    stats: {
      lessonCount: totalLessons,
      watchedCount: totalWatched,
      percent: totalLessons ? Math.round((totalWatched / totalLessons) * 100) : 0,
      quizCount: quizzes.length,
    },
    units: unitsPayload,
    orphanLessons: orphanLessons.map(lessonPayload),
    standaloneQuizzes: quizzes
      .filter((quiz) => !quiz.section)
      .map((quiz) => quizCard(quiz, summaries.get(String(quiz._id)))),
  };
}

module.exports = { subjectDetail, attemptSummary, quizCard };
