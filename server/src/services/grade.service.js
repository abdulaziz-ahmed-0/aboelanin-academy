const Grade = require('../models/Grade');
const Subject = require('../models/Subject');
const Lesson = require('../models/Lesson');
const Quiz = require('../models/Quiz');

async function catalog(user) {
  const [grades, subjects, lessonCounts, quizCounts] = await Promise.all([
    Grade.find().sort({ order: 1 }),
    Subject.find({ isPublished: true }).sort({ order: 1 }),
    Lesson.aggregate([{ $match: { isPublished: true } }, { $group: { _id: '$subject', count: { $sum: 1 } } }]),
    // the free trial exam belongs to no grade, so it never shows in a subject's count
    Quiz.aggregate([{ $match: { isPublished: true, isFreeForAll: { $ne: true } } }, { $group: { _id: '$subject', count: { $sum: 1 } } }]),
  ]);

  const lessonsBySubject = new Map(lessonCounts.map((row) => [String(row._id), row.count]));
  const quizzesBySubject = new Map(quizCounts.map((row) => [String(row._id), row.count]));

  const seen = new Set();
  const uniqueGrades = grades.filter((grade) => {
    const key = String(grade.slug);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  // a student sees the grade they signed up for, and only it. A student whose grade is
  // missing gets nothing here - showing every grade was a fail-open, not a fallback.
  const visible = user && user.role === 'student'
    ? user.grade
      ? uniqueGrades.filter((grade) => String(grade._id) === String(user.grade))
      : []
    : uniqueGrades;

  return visible.map((grade) => ({
    id: grade._id,
    slug: grade.slug,
    title: grade.title,
    stage: grade.stage,
    stageTitle: grade.stageTitle,
    description: grade.description,
    subjects: subjects
      .filter((subject) => String(subject.grade) === String(grade._id))
      .filter((subject, index, all) => all.findIndex((row) => String(row.slug) === String(subject.slug)) === index)
      .map((subject) => ({
        id: subject._id,
        slug: subject.slug,
        title: subject.title,
        color: subject.color,
        description: subject.description,
        lessonCount: lessonsBySubject.get(String(subject._id)) || 0,
        quizCount: quizzesBySubject.get(String(subject._id)) || 0,
      })),
  }));
}

async function gradeBySlug(slug) {
  return Grade.findOne({ slug });
}

async function gradeById(id) {
  return Grade.findById(id).catch(() => null);
}

// every grade, for the "change my grade" picker in the student's account
async function allGrades() {
  const grades = await Grade.find().sort({ order: 1 });
  const seen = new Set();
  const rows = [];
  for (const grade of grades) {
    if (seen.has(grade.slug)) continue;
    seen.add(grade.slug);
    rows.push({
      id: grade._id,
      slug: grade.slug,
      title: grade.title,
      stage: grade.stage,
      stageTitle: grade.stageTitle,
    });
  }
  return rows;
}

// the open trial exams: any published quiz flagged isFreeForAll, for everyone
async function trialExams() {
  const quizzes = await Quiz.find({ isPublished: true, isFreeForAll: true }).sort({ order: 1 });
  return quizzes.map((quiz) => ({
    id: quiz._id,
    title: quiz.title,
    description: quiz.description,
    kind: quiz.kind,
    durationMinutes: quiz.durationMinutes,
    attemptsAllowed: quiz.attemptsAllowed,
    questionCount: (quiz.questions || []).length,
    windowFrom: quiz.windowFrom,
    windowTo: quiz.windowTo,
  }));
}

module.exports = { catalog, gradeBySlug, gradeById, allGrades, trialExams };
