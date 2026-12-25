const express = require('express');
const controller = require('../controllers/catalog.controller');
const { optionalAuth, requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/catalog', controller.catalog);
router.get('/grades/:slug', controller.grade);
router.get('/subjects/:slug', optionalAuth, controller.subject);

router.get('/me/dashboard', requireAuth, controller.myDashboard);
router.get('/me/subjects/:subjectId/sections', requireAuth, controller.subjectCounters);

module.exports = router;
