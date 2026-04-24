const { Review, Comment } = require('../models/index');
const Note = require('../models/Note');
const { getNotificationService } = require('../services/notificationService');

// ─── REVIEWS ──────────────────────────────────────────────────────────────────

// POST /api/reviews
const addReview = async (req, res, next) => {
  try {
    const { noteId, rating, comment } = req.body;

    const existing = await Review.findOne({ userId: req.user._id, noteId });
    if (existing) {
      return res.status(400).json({ error: 'You have already reviewed this note.' });
    }

    const review = await Review.create({
      noteId,
      rating,
      comment,
      userId: req.user._id,
    });

    // Recalculate note's average rating
    const stats = await Review.aggregate([
      { $match: { noteId: review.noteId } },
      { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]);

    if (stats.length > 0) {
      await Note.findByIdAndUpdate(noteId, {
        averageRating: Math.round(stats[0].avg * 10) / 10,
        reviewCount: stats[0].count,
      });
    }

    await review.populate('userId', 'name avatar');
    res.status(201).json({ message: 'Review added.', review });
  } catch (error) {
    next(error);
  }
};

// GET /api/reviews/:noteId
const getNoteReviews = async (req, res, next) => {
  try {
    const { sort = 'latest', page = 1, limit = 10 } = req.query;
    const sortBy = sort === 'topRated' ? { rating: -1 } : { createdAt: -1 };

    const reviews = await Review.find({ noteId: req.params.noteId })
      .sort(sortBy)
      .skip((page - 1) * limit)
      .limit(parseInt(limit))
      .populate('userId', 'name avatar');

    res.json({ reviews });
  } catch (error) {
    next(error);
  }
};

// ─── COMMENTS ─────────────────────────────────────────────────────────────────

// POST /api/comments
const addComment = async (req, res, next) => {
  try {
    const { noteId, text, parentId } = req.body;

    const comment = await Comment.create({
      noteId,
      text,
      parentId: parentId || null,
      userId: req.user._id,
    });

    await comment.populate('userId', 'name avatar');

    // Emit real-time notification
    const ns = getNotificationService();
    if (ns) {
      const note = await Note.findById(noteId).select('authorId title');
      if (note && note.authorId.toString() !== req.user._id.toString()) {
        ns.emitNotification(note.authorId.toString(), {
          type: 'NEW_COMMENT',
          message: `${req.user.name} commented on "${note.title}"`,
          noteId,
          commentId: comment._id,
        });
      }
    }

    res.status(201).json({ message: 'Comment added.', comment });
  } catch (error) {
    next(error);
  }
};

// GET /api/comments/:noteId
const getNoteComments = async (req, res, next) => {
  try {
    const { page = 1, limit = 20 } = req.query;

    // Get top-level comments
    const comments = await Comment.find({
      noteId: req.params.noteId,
      parentId: null,
    })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit))
      .populate('userId', 'name avatar');

    // Get replies for each comment
    const commentIds = comments.map((c) => c._id);
    const replies = await Comment.find({ parentId: { $in: commentIds } })
      .sort({ createdAt: 1 })
      .populate('userId', 'name avatar');

    // Nest replies under their parents
    const result = comments.map((comment) => ({
      ...comment.toObject(),
      replies: replies.filter(
        (r) => r.parentId.toString() === comment._id.toString()
      ),
    }));

    res.json({ comments: result });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/comments/:id
const deleteComment = async (req, res, next) => {
  try {
    const comment = await Comment.findById(req.params.id);
    if (!comment) return res.status(404).json({ error: 'Comment not found.' });

    if (
      comment.userId.toString() !== req.user._id.toString() &&
      req.user.role !== 'admin'
    ) {
      return res.status(403).json({ error: 'Not authorized.' });
    }

    await comment.deleteOne();
    res.json({ message: 'Comment deleted.' });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  addReview,
  getNoteReviews,
  addComment,
  getNoteComments,
  deleteComment,
};
