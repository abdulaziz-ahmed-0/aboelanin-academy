const mongoose = require('mongoose');

// The teacher's own rhythm for the year: a week, a month, a workshop, a summary, an exam.
const SECTION_KINDS = ['week', 'month', 'workshop', 'summary', 'exam'];

const sectionSchema = new mongoose.Schema({
  unit: { type: mongoose.Schema.Types.ObjectId, ref: 'Unit', required: true, index: true },
  subject: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true, index: true },
  kind: { type: String, enum: SECTION_KINDS, required: true, default: 'week' },
  title: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  order: { type: Number, default: 0 },
  isPublished: { type: Boolean, default: true },
});

module.exports = mongoose.model('Section', sectionSchema);
module.exports.SECTION_KINDS = SECTION_KINDS;
