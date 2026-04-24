const Note = require('../models/Note');
const User = require('../models/User');
const { getNotificationService } = require('../services/notificationService');

// GET /api/notes
const getNotes = async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 20,
      search,
      subject,
      semester,
      unit,
      sort = 'latest',
      saved,
    } = req.query;

    const query = { isPublic: true };

    // Text search
    if (search) {
      query.$text = { $search: search };
    }

    // Filters
    if (subject) query.subject = new RegExp(subject, 'i');
    if (semester) query.semester = semester;
    if (unit) query.unit = new RegExp(unit, 'i');

    // Saved/bookmarked notes filter
    if (saved === 'true' && req.user) {
      const user = await User.findById(req.user._id);
      query._id = { $in: user.bookmarks };
    }

    // Sort options
    const sortOptions = {
      latest: { createdAt: -1 },
      popular: { downloads: -1 },
      topRated: { averageRating: -1 },
      trending: { isTrending: -1, views: -1 },
    };
    const sortBy = sortOptions[sort] || sortOptions.latest;

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const [notes, total] = await Promise.all([
      Note.find(query)
        .sort(sortBy)
        .skip(skip)
        .limit(parseInt(limit))
        .populate('authorId', 'name avatar'),
      Note.countDocuments(query),
    ]);

    res.json({
      notes,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/notes/:id
const getNoteById = async (req, res, next) => {
  try {
    const note = await Note.findByIdAndUpdate(
      req.params.id,
      { $inc: { views: 1 } },
      { new: true }
    ).populate('authorId', 'name avatar email');

    if (!note) return res.status(404).json({ error: 'Note not found.' });

    res.json({ note });
  } catch (error) {
    next(error);
  }
};

// POST /api/notes/upload
const uploadNote = async (req, res, next) => {
  try {
    const {
      title,
      description,
      semester,
      subject,
      unit,
      topic,
      videoLink,
      content,
      tags,
    } = req.body;

    const noteData = {
      title,
      description,
      semester,
      subject,
      unit,
      topic,
      videoLink,
      content,
      tags: tags ? JSON.parse(tags) : [],
      authorId: req.user._id,
    };

    // Handle file uploads
    if (req.files) {
      if (req.files.file && req.files.file[0]) {
        noteData.fileUrl = req.files.file[0].location;
        noteData.fileType = req.files.file[0].mimetype.includes('pdf')
          ? 'pdf'
          : req.files.file[0].mimetype.includes('image')
          ? 'image'
          : 'text';
      }
      if (req.files.audio && req.files.audio[0]) {
        noteData.audioUrl = req.files.audio[0].location;
      }
    } else if (req.file) {
      noteData.fileUrl = req.file.location;
    }

    const note = await Note.create(noteData);

    // Increment user upload count
    await User.findByIdAndUpdate(req.user._id, { $inc: { totalUploads: 1 } });

    res.status(201).json({ message: 'Note uploaded successfully.', note });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/notes/:id
const updateNote = async (req, res, next) => {
  try {
    const note = await Note.findById(req.params.id);
    if (!note) return res.status(404).json({ error: 'Note not found.' });

    if (
      note.authorId.toString() !== req.user._id.toString() &&
      req.user.role !== 'admin'
    ) {
      return res.status(403).json({ error: 'Not authorized to edit this note.' });
    }

    const updated = await Note.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });

    // Notify subscribers via socket
    const ns = getNotificationService();
    if (ns) ns.emitNoteUpdate(req.params.id, updated);

    res.json({ message: 'Note updated.', note: updated });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/notes/:id
const deleteNote = async (req, res, next) => {
  try {
    const note = await Note.findById(req.params.id);
    if (!note) return res.status(404).json({ error: 'Note not found.' });

    if (
      note.authorId.toString() !== req.user._id.toString() &&
      req.user.role !== 'admin'
    ) {
      return res.status(403).json({ error: 'Not authorized to delete this note.' });
    }

    await note.deleteOne();
    res.json({ message: 'Note deleted.' });
  } catch (error) {
    next(error);
  }
};

// POST /api/notes/:id/download
const trackDownload = async (req, res, next) => {
  try {
    const note = await Note.findByIdAndUpdate(
      req.params.id,
      { $inc: { downloads: 1 } },
      { new: true }
    );
    if (!note) return res.status(404).json({ error: 'Note not found.' });

    await User.findByIdAndUpdate(note.authorId, { $inc: { totalDownloads: 1 } });

    res.json({ fileUrl: note.fileUrl, downloads: note.downloads });
  } catch (error) {
    next(error);
  }
};

// GET /api/notes/trending
const getTrending = async (req, res, next) => {
  try {
    const notes = await Note.find({ isPublic: true })
      .sort({ views: -1, downloads: -1 })
      .limit(10)
      .populate('authorId', 'name avatar');
    res.json({ notes });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getNotes,
  getNoteById,
  uploadNote,
  updateNote,
  deleteNote,
  trackDownload,
  getTrending,
};
