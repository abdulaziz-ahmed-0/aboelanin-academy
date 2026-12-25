const express = require('express');
const controller = require('../controllers/lesson.controller');
const validate = require('../middleware/validate');
const { optionalAuth, requireAuth } = require('../middleware/auth');
const { progressRules } = require('../validators/content.validators');

const router = express.Router();

router.get('/:id', optionalAuth, controller.detail);
router.put('/:id/progress', requireAuth, progressRules, validate, controller.progress);
router.delete('/:id/progress', requireAuth, controller.resetProgress);

module.exports = router;
