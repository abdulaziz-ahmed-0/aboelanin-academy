const mongoose = require('mongoose');

const lessonSchema = new mongoose.Schema({
  subject: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true, index: true },
  unit: { type: mongoose.Schema.Types.ObjectId, ref: 'Unit', index: true },
  section: { type: mongoose.Schema.Types.ObjectId, ref: 'Section', index: true },
  title: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  youtubeUrl: { type: String, default: '' },
  // the teacher has not filmed it yet: the lesson ships with its memo and quiz,
  // and students see "the video is coming soon" instead of a player
  videoPending: { type: Boolean, default: false },
  youtubeId: { type: String, default: '', index: true },
  pdfUrl: { type: String, default: '' },
  // the memo the teacher uploads to Vercel Blob (the link above stays as an alternative)
  pdf: {
    type: new mongoose.Schema(
      {
        url: { type: String, default: '' },
        filename: { type: String, default: '' },
        size: { type: Number, default: 0 },
        contentType: { type: String, default: '' },
        uploadedAt: { type: Date, default: Date.now },
      },
      { _id: false }
    ),
    default: null,
  },
  // extra material the teacher attaches to the lesson: another pdf, a link, an image
  resources: {
    type: [
      {
        label: { type: String, default: '' },
        url: { type: String, default: '' },
        type: { type: String, enum: ['link', 'image', 'pdf'], default: 'link' },
        filename: { type: String, default: '' },
        size: { type: Number, default: 0 },
      },
    ],
    default: [],
  },
  durationMinutes: { type: Number, default: 0 },
  order: { type: Number, default: 0 },
  isPublished: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now },
});

lessonSchema.virtual('embedUrl').get(function embedUrl() {
  return this.youtubeId ? `https://www.youtube-nocookie.com/embed/${this.youtubeId}` : '';
});

lessonSchema.set('toJSON', { virtuals: true });
lessonSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Lesson', lessonSchema);
