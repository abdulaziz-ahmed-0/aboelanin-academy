const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
  phone: { type: String, trim: true, index: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['student', 'admin'], default: 'student', index: true },
  grade: { type: mongoose.Schema.Types.ObjectId, ref: 'Grade', default: null },
  school: { type: String, trim: true },
  avatarColor: { type: String, default: '#1F6F8B' },
  isActive: { type: Boolean, default: true },
  lastSeenAt: { type: Date, default: Date.now },
  // brute-force guard on this account, independent of the per-IP limit
  failedLogins: { type: Number, default: 0, select: false },
  lockUntil: { type: Date, default: null, select: false },
  // every token signed before this moment stops working
  passwordChangedAt: { type: Date, default: null },
  // set when the teacher hands out a temporary password: the account works only
  // for changing it until it is replaced
  mustChangePassword: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
});

userSchema.methods.setPassword = async function setPassword(plain) {
  this.passwordHash = await bcrypt.hash(plain, 10);
};

userSchema.methods.checkPassword = function checkPassword(plain) {
  if (!this.passwordHash) return Promise.resolve(false);
  return bcrypt.compare(plain, this.passwordHash);
};

userSchema.methods.toPublic = function toPublic() {
  return {
    id: this._id,
    name: this.name,
    email: this.email,
    phone: this.phone || '',
    role: this.role,
    grade: this.grade,
    school: this.school || '',
    avatarColor: this.avatarColor,
    isActive: this.isActive !== false,
    mustChangePassword: Boolean(this.mustChangePassword),
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('User', userSchema);
