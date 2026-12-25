const express = require('express');
const controller = require('../controllers/quiz.controller');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { attemptRules } = require('../validators/content.validators');

const router = express.Router();

router.use(requireAuth);
router.get('/', controller.myAttempts);
router.get('/:id', controller.attempt);
router.post('/:id/submit', attemptRules, validate, controller.submit);
// autosave: keeps the answer sheet while the attempt runs, without grading or submitting
router.patch('/:id/answers', attemptRules, validate, controller.autosave);
router.delete('/:id', requireAuth, controller.abandon);

module.exports = router;
