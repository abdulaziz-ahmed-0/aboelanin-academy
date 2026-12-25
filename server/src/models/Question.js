const mongoose = require('mongoose');

// One bank for everything: quizzes, homework and exams all point here.
const QUESTION_TYPES = ['mcq', 'truefalse', 'fill'];

const questionSchema = new mongoose.Schema({
  subject: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true, index: true },
  unit: { type: mongoose.Schema.Types.ObjectId, ref: 'Unit', index: true },
  lesson: { type: mongoose.Schema.Types.ObjectId, ref: 'Lesson', index: true },
  type: { type: String, enum: QUESTION_TYPES, required: true },
  text: { type: String, required: true, trim: true },
  options: { type: [String], default: [] },
  correctIndex: { type: Number, default: null },
  correctBoolean: { type: Boolean, default: null },
  acceptedAnswers: { type: [String], default: [] },
  // a question can be a photo (or a few photos) of the problem, shown above the choices
  images: { type: [String], default: [] },
  explanation: { type: String, default: '' },
  difficulty: { type: String, enum: ['easy', 'medium', 'hard'], default: 'medium' },
  points: { type: Number, default: 1, min: 0 },
  timesAnswered: { type: Number, default: 0 },
  timesCorrect: { type: Number, default: 0 },
  isPublished: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now },
});

questionSchema.index({ text: 'text', explanation: 'text' });

module.exports = mongoose.model('Question', questionSchema);
module.exports.QUESTION_TYPES = QUESTION_TYPES;
