const mongoose = require('mongoose');

const lessonProgressSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  lesson: { type: mongoose.Schema.Types.ObjectId, ref: 'Lesson', required: true, index: true },
  subject: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', index: true },
  section: { type: mongoose.Schema.Types.ObjectId, ref: 'Section', index: true },
  watchedPercent: { type: Number, default: 0, min: 0, max: 100 },
  watchedSeconds: { type: Number, default: 0 },
  completed: { type: Boolean, default: false },
  lastWatchedAt: { type: Date, default: Date.now },
});

lessonProgressSchema.index({ user: 1, lesson: 1 }, { unique: true });
lessonProgressSchema.index({ user: 1, lastWatchedAt: -1 });

module.exports = mongoose.model('LessonProgress', lessonProgressSchema);
