const mongoose = require('mongoose');

const subjectSchema = new mongoose.Schema({
  slug: { type: String, required: true, unique: true, index: true },
  title: { type: String, required: true, trim: true },
  grade: { type: mongoose.Schema.Types.ObjectId, ref: 'Grade', required: true, index: true },
  color: { type: String, default: '#1F6F8B' },
  description: { type: String, default: '' },
  order: { type: Number, default: 0 },
  isPublished: { type: Boolean, default: true },
});

module.exports = mongoose.model('Subject', subjectSchema);
