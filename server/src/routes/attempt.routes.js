const express = require('express');
const controller = require('../controllers/quiz.controller');
const validate = require('../middleware/validate');
const { optionalAuth, blockTempPassword, requireAuth } = require('../middleware/auth');
const { attemptRules } = require('../validators/content.validators');

const router = express.Router();

// a guest's trial attempt is owned by their guest key, checked in the service
router.use(optionalAuth, blockTempPassword);
router.get('/', requireAuth, controller.myAttempts);
router.get('/:id', controller.attempt);
router.post('/:id/submit', attemptRules, validate, controller.submit);
// autosave: keeps the answer sheet while the attempt runs, without grading or submitting
router.patch('/:id/answers', attemptRules, validate, controller.autosave);
router.delete('/:id', controller.abandon);

module.exports = router;
