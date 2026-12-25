const mongoose = require('mongoose');

// quiz = graded short test, homework = same engine without grade pressure,
// exam = timed paper, also used for the free lead-magnet exam.
const QUIZ_KINDS = ['quiz', 'homework', 'exam'];

const quizQuestionSchema = new mongoose.Schema(
  {
    question: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', required: true },
    points: { type: Number, default: 1, min: 0 },
    order: { type: Number, default: 0 },
  },
  { _id: false }
);

const quizSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  kind: { type: String, enum: QUIZ_KINDS, required: true, default: 'quiz' },
  subject: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true, index: true },
  unit: { type: mongoose.Schema.Types.ObjectId, ref: 'Unit', index: true },
  section: { type: mongoose.Schema.Types.ObjectId, ref: 'Section', index: true },
  lesson: { type: mongoose.Schema.Types.ObjectId, ref: 'Lesson', index: true },
  questions: { type: [quizQuestionSchema], default: [] },
  durationMinutes: { type: Number, default: 0, min: 0 },
  attemptsAllowed: { type: Number, default: 0, min: 0 },
  showAnswers: { type: Boolean, default: true },
  // حل: the teacher's own solution video, shown as its own row beside the quiz
  solutionVideoUrl: { type: String, default: '' },
  solutionVideoId: { type: String, default: '' },
  solutionNote: { type: String, default: '' },
  countsTowardsGrade: { type: Boolean, default: true },
  isPublished: { type: Boolean, default: true },
  isFreeForAll: { type: Boolean, default: false },
  windowFrom: { type: Date, default: null },
  windowTo: { type: Date, default: null },
  order: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
});

quizSchema.virtual('questionCount').get(function questionCount() {
  return (this.questions || []).length;
});

quizSchema.set('toJSON', { virtuals: true });
quizSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Quiz', quizSchema);
module.exports.QUIZ_KINDS = QUIZ_KINDS;
