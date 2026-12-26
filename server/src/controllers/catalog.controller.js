const asyncHandler = require('../utils/asyncHandler');
const gradeService = require('../services/grade.service');
const subjectService = require('../services/subject.service');
const progressService = require('../services/progress.service');
const ApiError = require('../utils/ApiError');

const catalog = asyncHandler(async (req, res) => {
  const [grades, trialExams] = await Promise.all([
    gradeService.catalog(req.user),
    gradeService.trialExams(),
  ]);
  res.json({ grades, trialExams });
});

// every grade, unfiltered: the student's account needs it to change their grade
const grades = asyncHandler(async (req, res) => {
  res.json({ grades: await gradeService.allGrades() });
});

const grade = asyncHandler(async (req, res) => {
  const found = await gradeService.gradeBySlug(req.params.slug);
  if (!found) throw ApiError.notFound('الصف ده مش موجود');
  // a student who lands on another grade's page is sent back to their own
  if (req.user && req.user.role === 'student' && req.user.grade && String(found._id) !== String(req.user.grade)) {
    const own = await gradeService.gradeById(req.user.grade);
    throw new ApiError(403, 'الصف ده مش صفك — هنرجعك لصفك', { code: 'grade-mismatch', slug: own ? own.slug : null });
  }
  const grades = await gradeService.catalog(req.user);
  const entry = grades.find((row) => row.slug === found.slug);
  res.json({ grade: entry });
});

const subject = asyncHandler(async (req, res) => {
  const data = await subjectService.subjectDetail(req.params.slug, req.user);
  res.json(data);
});

const myDashboard = asyncHandler(async (req, res) => {
  const data = await progressService.dashboard(req.user);
  res.json(data);
});

const subjectCounters = asyncHandler(async (req, res) => {
  const items = await progressService.sectionCounters(req.user, req.params.subjectId);
  res.json({ items });
});

module.exports = { catalog, grades, grade, subject, myDashboard, subjectCounters };
