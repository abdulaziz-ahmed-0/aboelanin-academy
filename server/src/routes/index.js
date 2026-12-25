const express = require('express');
const brand = require('../config/brand');
const parentRoutes = require('./parent.routes');

const router = express.Router();

router.get('/health', (req, res) => res.json({ ok: true, service: 'aboelanin-api', time: new Date().toISOString() }));
router.get('/brand', (req, res) => res.json({ brand }));

router.use('/auth', require('./auth.routes'));
router.use('/', require('./catalog.routes'));
router.use('/lessons', require('./lesson.routes'));
router.use('/quizzes', require('./quiz.routes'));
router.use('/attempts', require('./attempt.routes'));
router.use('/parent-links', parentRoutes.authed);
router.use('/parent', parentRoutes);
router.use('/admin', require('./admin.routes'));

module.exports = router;
