const mongoose = require('mongoose');

const noteSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      maxlength: [100, 'Title cannot exceed 100 characters'],
    },
    description: { type: String, trim: true, maxlength: 500 },

    // Hierarchy
    semester: { type: String, required: true, trim: true },
    subject: { type: String, required: true, trim: true },
    unit: { type: String, trim: true },
    topic: { type: String, trim: true },

    // Files
    fileUrl: { type: String, default: null },      // PDF or image
    fileType: { type: String, enum: ['pdf', 'image', 'text', null], default: null },
    audioUrl: { type: String, default: null },      // Audio explanation
    videoLink: { type: String, default: null },     // YouTube URL

    // Content (for text notes)
    content: { type: String, default: null },

    // Author
    authorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    // Stats
    downloads: { type: Number, default: 0 },
    views: { type: Number, default: 0 },
    averageRating: { type: Number, default: 0, min: 0, max: 5 },
    reviewCount: { type: Number, default: 0 },

    // AI summary
    aiSummary: { type: String, default: null },

    tags: [{ type: String, trim: true }],
    isPublic: { type: Boolean, default: true },
    isTrending: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Full-text search index
noteSchema.index({ title: 'text', subject: 'text', topic: 'text', tags: 'text' });
noteSchema.index({ semester: 1, subject: 1 });
noteSchema.index({ downloads: -1 });
noteSchema.index({ averageRating: -1 });
noteSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Note', noteSchema);
