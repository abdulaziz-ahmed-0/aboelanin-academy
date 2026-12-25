const mongoose = require('mongoose');

// A read-only link for a parent: no account, no password, just a long token.
const parentLinkSchema = new mongoose.Schema({
  token: { type: String, required: true, unique: true, index: true },
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  label: { type: String, default: 'ولي الأمر' },
  createdAt: { type: Date, default: Date.now },
  lastViewedAt: { type: Date, default: null },
  views: { type: Number, default: 0 },
  revokedAt: { type: Date, default: null },
});

module.exports = mongoose.model('ParentLink', parentLinkSchema);
