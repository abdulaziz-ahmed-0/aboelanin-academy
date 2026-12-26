const ParentLink = require('../models/ParentLink');
const User = require('../models/User');
const Attempt = require('../models/Attempt');
const LessonProgress = require('../models/LessonProgress');
const Lesson = require('../models/Lesson');
const Grade = require('../models/Grade');
const { token } = require('../utils/random');
const ApiError = require('../utils/ApiError');
const progressService = require('./progress.service');

const LINK_DAYS = ParentLink.LINK_DAYS || 90;
const LINK_MS = LINK_DAYS * 24 * 60 * 60 * 1000;

// a link made before the expiry existed has no expiresAt: it counts from its own
// creation date, so an old link does not become valid forever
function expiryOf(link) {
  if (link.expiresAt) return link.expiresAt;
  return new Date(new Date(link.createdAt).getTime() + LINK_MS);
}

function isExpired(link) {
  return expiryOf(link).getTime() <= Date.now();
}

function linkView(link) {
  const expiresAt = expiryOf(link);
  return {
    id: String(link._id),
    _id: link._id,
    token: link.token,
    label: link.label,
    createdAt: link.createdAt,
    lastViewedAt: link.lastViewedAt,
    views: link.views,
    expiresAt,
    expired: expiresAt.getTime() <= Date.now(),
  };
}

async function createLink(student, label) {
  const link = await ParentLink.create({
    token: token(18),
    student: student._id,
    label: label || 'ولي الأمر',
    expiresAt: new Date(Date.now() + LINK_MS),
  });
  return linkView(link);
}

async function listLinks(student) {
  // lean, so a link saved before expiresAt existed is read as it really is on disk
  const rows = await ParentLink.find({ student: student._id, revokedAt: null }).sort({ createdAt: -1 }).lean();
  return rows.map(linkView);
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
  // raw read: the schema default must not hand an old link a fresh 90 days
  const raw = await ParentLink.collection.findOne({ token: linkToken });
  if (!raw || raw.revokedAt) throw ApiError.notFound('اللينك ده مش شغال');
  if (isExpired(raw)) {
    throw new ApiError(410, 'اللينك ده انتهى — اطلب لينك جديد من حسابك', { code: 'link-expired', expiresAt: expiryOf(raw) });
  }
  const link = await ParentLink.findById(raw._id);

  const student = await User.findById(link.student);
  if (!student || !student.isActive) throw ApiError.notFound('اللينك ده مش شغال');

  const grade = student.grade ? await Grade.findById(student.grade) : null;
  const summary = await progressService.dashboard(student);
  // only the attempts of the grade the student is in now, so an old grade's scores
  // do not show up in the parent's report
  const gradeSubjects = student.grade
    ? await require('../models/Subject').find({ grade: student.grade }).select('_id')
    : [];
  const attemptFilter = { user: student._id, status: 'submitted', trial: { $ne: true } };
  if (student.grade) attemptFilter.subject = { $in: gradeSubjects.map((row) => row._id) };
  const attempts = await Attempt.find(attemptFilter)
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
      // an average over the subjects that actually have graded attempts: no data
      // means null (the page shows «لسه مفيش درجات»), never a made-up 0%
      averageScore: (() => {
        const scored = summary.subjects
          .map((s) => s.averageQuizScore)
          .filter((value) => typeof value === 'number' && Number.isFinite(value));
        if (!scored.length) return null;
        return Math.round(scored.reduce((sum, value) => sum + value, 0) / scored.length);
      })(),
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

module.exports = { createLink, listLinks, revoke, publicReport, expiryOf, isExpired, LINK_DAYS };
