const mongoose = require('mongoose');

const answerSchema = new mongoose.Schema(
  {
    question: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', required: true },
    value: { type: String, default: '' },
    isCorrect: { type: Boolean, default: false },
    // a fill answer the grader could not match: it waits for the teacher, it is not wrong
    pending: { type: Boolean, default: false },
    points: { type: Number, default: 0 },
    maxPoints: { type: Number, default: 1 },
  },
  { _id: false }
);

const attemptSchema = new mongoose.Schema({
  // a guest trial attempt has no user: it belongs to the browser's guest key
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
  guestKey: { type: String, default: null, index: true },
  quiz: { type: mongoose.Schema.Types.ObjectId, ref: 'Quiz', required: true, index: true },
  subject: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', index: true },
  answers: { type: [answerSchema], default: [] },
  score: { type: Number, default: 0 },
  totalPoints: { type: Number, default: 0 },
  percent: { type: Number, default: 0 },
  status: { type: String, enum: ['in_progress', 'submitted'], default: 'in_progress', index: true },
  // a teacher's practice run: scored normally but never counted in student data
  trial: { type: Boolean, default: false, index: true },
  startedAt: { type: Date, default: Date.now },
  // set when the quiz has a duration, so the server owns the deadline, not the browser
  expiresAt: { type: Date, default: null },
  autoSubmitted: { type: Boolean, default: false },
  // true while at least one answer waits for the teacher's decision
  needsReview: { type: Boolean, default: false, index: true },
  pendingCount: { type: Number, default: 0 },
  submittedAt: { type: Date, default: null },
  // the last time an answer sheet was saved while the attempt was still running
  lastSavedAt: { type: Date, default: null },
  secondsSpent: { type: Number, default: 0 },
});

attemptSchema.index({ user: 1, quiz: 1, status: 1 });
attemptSchema.index({ guestKey: 1, quiz: 1, status: 1 });

module.exports = mongoose.model('Attempt', attemptSchema);
