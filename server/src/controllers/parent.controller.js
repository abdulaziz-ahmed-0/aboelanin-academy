const asyncHandler = require('../utils/asyncHandler');
const parentService = require('../services/parent.service');

const create = asyncHandler(async (req, res) => {
  const link = await parentService.createLink(req.user, req.body.label);
  res.status(201).json({ link });
});

const list = asyncHandler(async (req, res) => {
  const items = await parentService.listLinks(req.user);
  res.json({ items });
});

const revoke = asyncHandler(async (req, res) => {
  const link = await parentService.revoke(req.user, req.params.id);
  res.json({ link: { id: String(link._id), revokedAt: link.revokedAt } });
});

const publicReport = asyncHandler(async (req, res) => {
  const data = await parentService.publicReport(req.params.token);
  res.json(data);
});

module.exports = { create, list, revoke, publicReport };
