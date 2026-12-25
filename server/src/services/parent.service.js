const ParentLink = require('../models/ParentLink');
const User = require('../models/User');
const Attempt = require('../models/Attempt');
const LessonProgress = require('../models/LessonProgress');
const Lesson = require('../models/Lesson');
const Grade = require('../models/Grade');
const { token } = require('../utils/random');
const ApiError = require('../utils/ApiError');
const progressService = require('./progress.service');

async function createLink(student, label) {
  const link = await ParentLink.create({ token: token(18), student: student._id, label: label || 'ولي الأمر' });
  return link;
}

async function listLinks(student) {
  return ParentLink.find({ student: student._id, revokedAt: null }).sort({ createdAt: -1 });
}

async function revoke(student, id) {
  const link = await ParentLink.findOne({ _id: id, student: student._id });
  if (!link) throw ApiError.notFound('اللينك ده مش موجود');
  link.revokedAt = new Date();
  await link.save();
  return link;
}

// Public: no account needed. Shows progress and scores, nothing private.
async function publicReport(linkToken) {
  const link = await ParentLink.findOne({ token: linkToken });
  if (!link || link.revokedAt) throw ApiError.notFound('اللينك ده مش شغال');

  const student = await User.findById(link.student);
  if (!student || !student.isActive) throw ApiError.notFound('اللينك ده مش شغال');

  const grade = student.grade ? await Grade.findById(student.grade) : null;
  const summary = await progressService.dashboard(student);
  const attempts = await Attempt.find({ user: student._id, status: 'submitted', trial: { $ne: true } })
    .sort({ submittedAt: -1 })
    .limit(20)
    .populate('quiz', 'title kind');
  const lastProgress = await LessonProgress.findOne({ user: student._id }).sort({ lastWatchedAt: -1 }).populate('lesson');

  link.lastViewedAt = new Date();
  link.views += 1;
  await link.save();

  return {
    student: {
      name: student.name,
      grade: grade ? grade.title : '',
      avatarColor: student.avatarColor,
    },
    summary: {
      subjects: summary.subjects,
      lastLesson: lastProgress && lastProgress.lesson
        ? { title: lastProgress.lesson.title, watchedPercent: lastProgress.watchedPercent, lastWatchedAt: lastProgress.lastWatchedAt }
        : null,
      averageScore: summary.subjects.length
        ? Math.round(
            summary.subjects.filter((s) => s.averageQuizScore !== null).reduce((sum, s) => sum + (s.averageQuizScore || 0), 0) /
              Math.max(1, summary.subjects.filter((s) => s.averageQuizScore !== null).length)
          )
        : null,
    },
    attempts: attempts.map((attempt) => ({
      id: attempt._id,
      quiz: attempt.quiz ? attempt.quiz.title : '',
      kind: attempt.quiz ? attempt.quiz.kind : '',
      percent: attempt.percent,
      submittedAt: attempt.submittedAt,
    })),
    generatedAt: new Date(),
  };
}

module.exports = { createLink, listLinks, revoke, publicReport };
