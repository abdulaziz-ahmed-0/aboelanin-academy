const { body } = require('express-validator');
const { QUESTION_TYPES } = require('../models/Question');
const { QUIZ_KINDS } = require('../models/Quiz');
const { SECTION_KINDS } = require('../models/Section');

const lessonRules = [
  body('title').trim().isLength({ min: 3, max: 160 }).withMessage('عنوان الدرس مطلوب'),
  body('subject').isMongoId().withMessage('اختار المادة'),
  body('youtubeUrl').optional({ values: 'falsy' }).isString(),
  body('videoPending').optional().isBoolean(),
  body().custom((value, { req }) => {
    const hasLink = String(req.body.youtubeUrl || '').trim().length > 0;
    const later = req.body.videoPending === true || req.body.videoPending === 'true';
    if (!hasLink && !later) throw new Error('حط لينك الفيديو أو اختار إنه هيتسجل بعدين');
    return true;
  }),
];

const questionRules = [
  body('text').trim().isLength({ min: 5 }).withMessage('نص السؤال مطلوب'),
  body('type').isIn(QUESTION_TYPES).withMessage('نوع السؤال مش صحيح'),
  body('subject').isMongoId().withMessage('اختار المادة'),
  body('options').if((value, { req }) => req.body.type === 'mcq').isArray({ min: 2 }).withMessage('لازم اختيارين على الأقل'),
  body('correctIndex').if((value, { req }) => req.body.type === 'mcq').isInt({ min: 0 }).withMessage('حدد الإجابة الصحيحة'),
  body('acceptedAnswers')
    .if((value, { req }) => req.body.type === 'fill')
    .custom((value) => (Array.isArray(value) ? value.length > 0 : String(value || '').trim().length > 0))
    .withMessage('اكتب الإجابات المقبولة'),
];

const quizRules = [
  body('title').trim().isLength({ min: 3, max: 160 }).withMessage('عنوان الكويز مطلوب'),
  body('kind').isIn(QUIZ_KINDS).withMessage('نوع الكويز مش صحيح'),
  body('questions').isArray({ min: 1 }).withMessage('اختار سؤال واحد على الأقل للكويز'),
  body('subject').isMongoId().withMessage('اختار المادة'),
];

const sectionRules = [
  body('title').trim().isLength({ min: 2, max: 120 }).withMessage('عنوان القسم مطلوب'),
  body('kind').isIn(SECTION_KINDS).withMessage('نوع القسم مش صحيح'),
  body('unit').isMongoId().withMessage('اختار الوحدة'),
  body('subject').isMongoId().withMessage('اختار المادة'),
];

const attemptRules = [body('answers').isArray({ min: 0 }).withMessage('الإجابات مش صحيحة')];

const progressRules = [
  body('watchedPercent').optional().isFloat({ min: 0, max: 100 }).withMessage('نسبة المشاهدة مش صحيحة'),
  body('completed').optional().isBoolean(),
];

module.exports = { lessonRules, questionRules, quizRules, sectionRules, attemptRules, progressRules };
