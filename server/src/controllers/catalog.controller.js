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
  const rows = await gradeService.allGrades();
  // the "change my grade" picker in the account page needs every grade, and a grade is
  // only a name and a slug (the catalog already shows them to guests), so it asks for them
  if (String(req.query.scope || '') === 'picker') return res.json({ grades: rows });
  // everywhere else a student only ever sees their own grade, same as the catalog - and
  // none at all while their grade is missing
  if (req.user && req.user.role === 'student') {
    return res.json({
      grades: req.user.grade ? rows.filter((grade) => String(grade.id) === String(req.user.grade)) : [],
    });
  }
  res.json({ grades: rows });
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
