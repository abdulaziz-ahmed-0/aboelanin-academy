const express = require('express');
const controller = require('../controllers/admin.controller');
const validate = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const { lessonRules, lessonUpdateRules, questionRules, quizRules, sectionRules } = require('../validators/content.validators');

const router = express.Router();

router.use(requireAuth, requireRole('admin'));

router.get('/stats', controller.stats);
router.get('/students', controller.students);
router.patch('/students/:id', controller.updateStudent);
router.delete('/students/:id', controller.deleteStudent);
router.post('/students/:id/temp-password', controller.tempPassword);
router.get('/quizzes/:id/results', controller.quizResults);
router.get('/attempts/pending', controller.pendingReviews);
router.post('/attempts/:id/review', controller.reviewAnswer);
router.get('/questions/:id/report', controller.questionReport);

router.get('/grades', controller.listGrades);
router.post('/grades', controller.createGrade);
router.patch('/grades/:id', controller.updateGrade);
router.delete('/grades/:id', controller.deleteGrade);

router.get('/subjects', controller.listSubjects);
router.post('/subjects', controller.createSubject);
router.patch('/subjects/:id', controller.updateSubject);
router.delete('/subjects/:id', controller.deleteSubject);

router.get('/units', controller.listUnits);
router.post('/units', controller.createUnit);
router.post('/units/reorder', controller.reorderUnits);
router.patch('/units/:id', controller.updateUnit);
router.delete('/units/:id', controller.removeUnit);

router.get('/sections', controller.listSections);
router.post('/sections', sectionRules, validate, controller.createSection);
router.patch('/sections/:id', controller.updateSection);
router.delete('/sections/:id', controller.deleteSection);

router.get('/lessons', controller.listLessons);
router.get('/lessons/:id/editor', controller.lessonEditor);
router.patch('/lessons/reorder', controller.reorder);
router.post('/lessons', lessonRules, validate, controller.createLesson);
router.patch('/lessons/:id', lessonUpdateRules, validate, controller.updateLesson);
router.delete('/lessons/:id', controller.deleteLesson);

router.get('/uploads/status', controller.uploadStatus);
router.post('/uploads', controller.uploadToken);

router.get('/questions/template', controller.questionTemplate);
router.post('/questions/import/preview', controller.questionImportPreview);
router.post('/questions/bulk', controller.bulkCreateQuestions);
router.get('/questions', controller.listQuestions);
router.post('/questions', questionRules, validate, controller.createQuestion);
router.patch('/questions/:id', controller.updateQuestion);
router.delete('/questions/:id', controller.deleteQuestion);

router.get('/quizzes', controller.listQuizzes);
router.post('/quizzes', quizRules, validate, controller.createQuiz);
router.patch('/quizzes/:id', controller.updateQuiz);
router.delete('/quizzes/:id', controller.deleteQuiz);

module.exports = router;
