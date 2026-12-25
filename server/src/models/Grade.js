const mongoose = require('mongoose');

const gradeSchema = new mongoose.Schema({
  slug: { type: String, required: true, unique: true, index: true },
  title: { type: String, required: true, trim: true },
  stage: { type: String, required: true, enum: ['prep', 'secondary'] },
  stageTitle: { type: String, required: true },
  order: { type: Number, default: 0 },
  description: { type: String, default: '' },
});

module.exports = mongoose.model('Grade', gradeSchema);
