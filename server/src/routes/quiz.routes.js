const express = require('express');
const controller = require('../controllers/quiz.controller');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);
router.get('/me/attempts', controller.myAttempts);
router.get('/:id', controller.detail);
router.post('/:id/start', controller.start);

module.exports = router;
