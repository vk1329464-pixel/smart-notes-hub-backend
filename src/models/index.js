const mongoose = require('mongoose');

// ─── Review ───────────────────────────────────────────────────────────────────
const reviewSchema = new mongoose.Schema(
  {
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
    },
    comment: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    noteId: { type: mongoose.Schema.Types.ObjectId, ref: 'Note', required: true },
  },
  { timestamps: true }
);

// Prevent duplicate reviews
reviewSchema.index({ userId: 1, noteId: 1 }, { unique: true });

// ─── Comment ──────────────────────────────────────────────────────────────────
const commentSchema = new mongoose.Schema(
  {
    text: {
      type: String,
      required: [true, 'Comment text is required'],
      trim: true,
      maxlength: 1000,
    },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    noteId: { type: mongoose.Schema.Types.ObjectId, ref: 'Note', required: true },
    parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Comment', default: null },
    likes: { type: Number, default: 0 },
  },
  { timestamps: true }
);

commentSchema.index({ noteId: 1, createdAt: -1 });

// ─── Quiz ─────────────────────────────────────────────────────────────────────
const quizQuestionSchema = new mongoose.Schema({
  question: { type: String, required: true },
  options: [{ type: String }],
  correctIndex: { type: Number, required: true },
  explanation: { type: String },
});

const quizSchema = new mongoose.Schema(
  {
    noteId: { type: mongoose.Schema.Types.ObjectId, ref: 'Note', required: true },
    questions: [quizQuestionSchema],
    generatedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

const quizResultSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    noteId: { type: mongoose.Schema.Types.ObjectId, ref: 'Note', required: true },
    quizId: { type: mongoose.Schema.Types.ObjectId, ref: 'Quiz', required: true },
    score: { type: Number, required: true },
    total: { type: Number, required: true },
    timeTaken: { type: Number }, // seconds
    answers: [{ type: Number }],
  },
  { timestamps: true }
);

quizResultSchema.index({ userId: 1, createdAt: -1 });

module.exports = {
  Review: mongoose.model('Review', reviewSchema),
  Comment: mongoose.model('Comment', commentSchema),
  Quiz: mongoose.model('Quiz', quizSchema),
  QuizResult: mongoose.model('QuizResult', quizResultSchema),
};
