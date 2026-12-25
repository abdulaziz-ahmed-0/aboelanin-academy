const express = require('express');
const controller = require('../controllers/parent.controller');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/:token', controller.publicReport);

const authed = express.Router();
authed.use(requireAuth);
authed.get('/', controller.list);
authed.post('/', controller.create);
authed.delete('/:id', controller.revoke);

module.exports = router;
module.exports.authed = authed;
