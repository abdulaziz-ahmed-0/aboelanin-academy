const Lesson = require('../models/Lesson');
const Subject = require('../models/Subject');
const Section = require('../models/Section');
const Grade = require('../models/Grade');
const Attempt = require('../models/Attempt');
const LessonProgress = require('../models/LessonProgress');

async function subjectProgress(user, subjectId) {
  const [lessons, progress, quizzes, attempts] = await Promise.all([
    Lesson.find({ subject: subjectId, isPublished: true }).sort({ order: 1 }),
    LessonProgress.find({ user: user._id, subject: subjectId }),
    require('../models/Quiz').find({ subject: subjectId, isPublished: true }),
    Attempt.find({ user: user._id, subject: subjectId, status: 'submitted' }),
  ]);

  const progressByLesson = new Map(progress.map((row) => [String(row.lesson), row]));
  const completed = lessons.filter((lesson) => progressByLesson.get(String(lesson._id))?.completed);
  const watched = lessons.filter((lesson) => (progressByLesson.get(String(lesson._id))?.watchedPercent || 0) > 0);

  const quizScores = quizzes.map((quiz) => {
    const rows = attempts.filter((attempt) => String(attempt.quiz) === String(quiz._id));
    return {
      quiz: quiz._id,
      title: quiz.title,
      kind: quiz.kind,
      attempts: rows.length,
      best: rows.length ? Math.round(Math.max(...rows.map((row) => row.percent))) : null,
      average: rows.length ? Math.round(rows.reduce((sum, row) => sum + row.percent, 0) / rows.length) : null,
    };
  });

  return {
    lessonCount: lessons.length,
    completedCount: completed.length,
    startedCount: watched.length,
    percent: lessons.length ? Math.round((completed.length / lessons.length) * 100) : 0,
    quizzes: quizScores,
    averageQuizScore: attempts.length
      ? Math.round(attempts.reduce((sum, row) => sum + row.percent, 0) / attempts.length)
      : null,
  };
}

async function dashboard(user) {
  // The subject list is the student's own grade. A teacher account has no grade,
  // and handing it the whole catalogue would read as if every subject were theirs.
  const isStudent = user.role === 'student';
  const [subjects, lastWatched] = await Promise.all([
    isStudent ? Subject.find({ isPublished: true }).sort({ order: 1 }) : Promise.resolve([]),
    LessonProgress.findOne({ user: user._id }).sort({ lastWatchedAt: -1 }).populate('lesson'),
  ]);

  const gradeSubjects = !isStudent
    ? []
    : user.grade
      ? subjects.filter((subject) => String(subject.grade) === String(user.grade))
      : [];

  const perSubject = [];
  for (const subject of gradeSubjects) {
    perSubject.push({ subject, ...(await subjectProgress(user, subject._id)) });
  }

  // a student who changed grade keeps their old attempts in the database, but the
  // dashboard must only show what belongs to the grade they are in now
  const gradeSubjectIds = gradeSubjects.map((subject) => subject._id);
  const attemptFilter = { user: user._id, status: 'submitted' };
  if (isStudent && user.grade) attemptFilter.subject = { $in: gradeSubjectIds };
  const attempts = await Attempt.find(attemptFilter).sort({ submittedAt: -1 }).limit(10).populate('quiz', 'title kind');
  const grade = user.grade ? await Grade.findById(user.grade) : null;

  let nextLesson = null;
  if (lastWatched && lastWatched.lesson) {
    const siblings = await Lesson.find({ subject: lastWatched.lesson.subject, isPublished: true }).sort({ order: 1 });
    const index = siblings.findIndex((row) => String(row._id) === String(lastWatched.lesson._id));
    const candidate = index >= 0 && index < siblings.length - 1 ? siblings[index + 1] : lastWatched.lesson;
    nextLesson = { id: candidate._id, title: candidate.title, subject: candidate.subject };
  }

  return {
    needsGrade: user.role === 'student' && !user.grade,
    grade: grade ? { id: grade._id, title: grade.title, stageTitle: grade.stageTitle } : null,
    subjects: perSubject.map((row) => ({
      id: row.subject._id,
      slug: row.subject.slug,
      title: row.subject.title,
      color: row.subject.color,
      lessonCount: row.lessonCount,
      completedCount: row.completedCount,
      percent: row.percent,
      averageQuizScore: row.averageQuizScore,
    })),
    lastLesson: lastWatched && lastWatched.lesson
      ? {
          id: lastWatched.lesson._id,
          title: lastWatched.lesson.title,
          watchedPercent: lastWatched.watchedPercent,
          lastWatchedAt: lastWatched.lastWatchedAt,
        }
      : null,
    continueLesson: nextLesson,
    recentAttempts: attempts.map((attempt) => ({
      id: attempt._id,
      quiz: attempt.quiz ? { id: attempt.quiz._id, title: attempt.quiz.title, kind: attempt.quiz.kind } : null,
      percent: attempt.percent,
      score: attempt.score,
      totalPoints: attempt.totalPoints,
      submittedAt: attempt.submittedAt,
    })),
  };
}

async function sectionCounters(user, subjectId) {
  const [sections, lessons, progress] = await Promise.all([
    Section.find({ subject: subjectId }).sort({ order: 1 }),
    Lesson.find({ subject: subjectId, isPublished: true }),
    LessonProgress.find({ user: user._id, subject: subjectId }),
  ]);
  const byLesson = new Map(progress.map((row) => [String(row.lesson), row]));
  return sections.map((section) => {
    const rows = lessons.filter((lesson) => String(lesson.section) === String(section._id));
    const watched = rows.filter((lesson) => byLesson.get(String(lesson._id))?.completed).length;
    return {
      section: { id: section._id, title: section.title, kind: section.kind },
      total: rows.length,
      watched,
      percent: rows.length ? Math.round((watched / rows.length) * 100) : 0,
    };
  });
}

module.exports = { dashboard, subjectProgress, sectionCounters };
