const { body } = require('express-validator');
const { QUESTION_TYPES } = require('../models/Question');
const { QUIZ_KINDS } = require('../models/Quiz');
const { SECTION_KINDS } = require('../models/Section');
const { parseVideo, UNSUPPORTED_VIDEO_MESSAGE } = require('../utils/video');

// the video link can arrive in the new `videoUrl` field or in the old `youtubeUrl`
function videoLinkFrom(body) {
  return [body.videoUrl, body.youtubeUrl].map((value) => String(value || '').trim()).find((value) => value) || '';
}

function videoPendingFrom(body) {
  return body.videoPending === true || body.videoPending === 'true';
}

// YouTube, Facebook or Vimeo - anything else is refused before it reaches the model
const videoLinkRule = body('videoUrl').custom((value, { req }) => {
  const link = videoLinkFrom(req.body);
  if (!link) return true;
  if (!parseVideo(link).provider) throw new Error(UNSUPPORTED_VIDEO_MESSAGE);
  return true;
});

const lessonRules = [
  body('title').trim().isLength({ min: 3, max: 160 }).withMessage('عنوان الدرس مطلوب'),
  body('subject').isMongoId().withMessage('اختار المادة'),
  body('youtubeUrl').optional({ values: 'falsy' }).isString(),
  body('videoUrl').optional({ values: 'falsy' }).isString(),
  body('videoPending').optional().isBoolean(),
  videoLinkRule,
  body().custom((value, { req }) => {
    const hasLink = videoLinkFrom(req.body).length > 0;
    if (!hasLink && !videoPendingFrom(req.body)) throw new Error('حط لينك الفيديو أو اختار إنه هيتسجل بعدين');
    return true;
  }),
];

// editing a lesson sends the whole form, but a small patch (publishing it, renaming it)
// must stay allowed without repeating the video link
const lessonUpdateRules = [
  body('title').optional().trim().isLength({ min: 3, max: 160 }).withMessage('عنوان الدرس مطلوب'),
  body('subject').optional().isMongoId().withMessage('اختار المادة'),
  body('youtubeUrl').optional({ values: 'falsy' }).isString(),
  body('videoUrl').optional({ values: 'falsy' }).isString(),
  body('videoPending').optional().isBoolean(),
  videoLinkRule,
  body().custom((value, { req }) => {
    const touchesVideo = ['videoUrl', 'youtubeUrl', 'videoPending'].some((key) => req.body[key] !== undefined);
    if (!touchesVideo) return true;
    const hasLink = videoLinkFrom(req.body).length > 0;
    if (!hasLink && !videoPendingFrom(req.body)) throw new Error('حط لينك الفيديو أو اختار إنه هيتسجل بعدين');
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

module.exports = { lessonRules, lessonUpdateRules, questionRules, quizRules, sectionRules, attemptRules, progressRules };
