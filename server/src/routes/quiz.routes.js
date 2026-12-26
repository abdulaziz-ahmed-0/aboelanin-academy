const express = require('express');
const controller = require('../controllers/quiz.controller');
const { optionalAuth, blockTempPassword, requireAuth } = require('../middleware/auth');

const router = express.Router();

// a guest may open the free trial exam, so the service decides who gets in
router.use(optionalAuth, blockTempPassword);
router.get('/me/attempts', requireAuth, controller.myAttempts);
router.get('/:id', controller.detail);
router.post('/:id/start', controller.start);

module.exports = router;
