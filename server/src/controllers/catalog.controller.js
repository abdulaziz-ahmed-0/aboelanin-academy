const asyncHandler = require('../utils/asyncHandler');
const gradeService = require('../services/grade.service');
const subjectService = require('../services/subject.service');
const progressService = require('../services/progress.service');
const ApiError = require('../utils/ApiError');

const catalog = asyncHandler(async (req, res) => {
  const grades = await gradeService.catalog();
  res.json({ grades });
});

const grade = asyncHandler(async (req, res) => {
  const found = await gradeService.gradeBySlug(req.params.slug);
  if (!found) throw ApiError.notFound('الصف ده مش موجود');
  const grades = await gradeService.catalog();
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

module.exports = { catalog, grade, subject, myDashboard, subjectCounters };
