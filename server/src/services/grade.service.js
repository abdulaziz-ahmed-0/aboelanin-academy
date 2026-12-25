const Grade = require('../models/Grade');
const Subject = require('../models/Subject');
const Lesson = require('../models/Lesson');
const Quiz = require('../models/Quiz');

async function catalog() {
  const [grades, subjects, lessonCounts, quizCounts] = await Promise.all([
    Grade.find().sort({ order: 1 }),
    Subject.find({ isPublished: true }).sort({ order: 1 }),
    Lesson.aggregate([{ $match: { isPublished: true } }, { $group: { _id: '$subject', count: { $sum: 1 } } }]),
    Quiz.aggregate([{ $match: { isPublished: true } }, { $group: { _id: '$subject', count: { $sum: 1 } } }]),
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

  return uniqueGrades.map((grade) => ({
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

module.exports = { catalog, gradeBySlug };
