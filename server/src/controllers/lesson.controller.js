const asyncHandler = require('../utils/asyncHandler');
const lessonService = require('../services/lesson.service');

const detail = asyncHandler(async (req, res) => {
  const data = await lessonService.lessonDetail(req.params.id, req.user);
  res.json(data);
});

const progress = asyncHandler(async (req, res) => {
  const saved = await lessonService.saveProgress(req.params.id, req.user, req.body);
  res.json({ progress: { watchedPercent: saved.watchedPercent, watchedSeconds: saved.watchedSeconds, completed: saved.completed } });
});

const resetProgress = asyncHandler(async (req, res) => {
  const progress = await lessonService.resetProgress(req.params.id, req.user);
  res.json({ progress });
});

module.exports = { detail, progress, resetProgress };
