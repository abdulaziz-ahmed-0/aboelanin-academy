const mongoose = require('mongoose');

const unitSchema = new mongoose.Schema({
  subject: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true, index: true },
  title: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  order: { type: Number, default: 0 },
  term: { type: String, enum: ['first', 'second', 'both'], default: 'both' },
});

module.exports = mongoose.model('Unit', unitSchema);
