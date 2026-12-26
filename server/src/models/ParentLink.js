const mongoose = require('mongoose');

// A read-only link for a parent: no account, no password, just a long token.
const LINK_DAYS = 90;

const parentLinkSchema = new mongoose.Schema({
  token: { type: String, required: true, unique: true, index: true },
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  label: { type: String, default: 'ولي الأمر' },
  createdAt: { type: Date, default: Date.now },
  // a parent link is a key to a child's grades: it does not stay valid forever
  expiresAt: { type: Date, default: () => new Date(Date.now() + LINK_DAYS * 24 * 60 * 60 * 1000) },
  lastViewedAt: { type: Date, default: null },
  views: { type: Number, default: 0 },
  revokedAt: { type: Date, default: null },
});

const ParentLink = mongoose.model('ParentLink', parentLinkSchema);
ParentLink.LINK_DAYS = LINK_DAYS;

module.exports = ParentLink;
