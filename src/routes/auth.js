// ─── routes/auth.js ───────────────────────────────────────────────────────────
const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const {
  register, login, getMe, updateProfile, toggleBookmark,
} = require('../controllers/authController');

router.post('/register', register);
router.post('/login', login);
router.get('/me', protect, getMe);
router.patch('/profile', protect, updateProfile);
router.post('/bookmark/:noteId', protect, toggleBookmark);

module.exports = router;

// ─────────────────────────────────────────────────────────────────────────────
// Save as routes/auth.js and create the others separately.
// Below are the other route files combined for reference.

/*
// routes/notes.js
const express = require('express');
const router = express.Router();
const multer = require('multer');
const { protect } = require('../middleware/auth');
const { uploadNote, uploadAudio } = require('../middleware/upload');
const {
  getNotes, getNoteById, uploadNote: uploadNoteCtrl,
  updateNote, deleteNote, trackDownload, getTrending,
} = require('../controllers/notesController');

const fields = uploadNote.fields([
  { name: 'file', maxCount: 1 },
  { name: 'audio', maxCount: 1 },
]);

router.get('/', getNotes);
router.get('/trending', getTrending);
router.get('/:id', getNoteById);
router.post('/upload', protect, fields, uploadNoteCtrl);
router.patch('/:id', protect, updateNote);
router.delete('/:id', protect, deleteNote);
router.post('/:id/download', protect, trackDownload);

module.exports = router;


// routes/reviews.js
const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { addReview, getNoteReviews } = require('../controllers/socialController');

router.post('/', protect, addReview);
router.get('/:noteId', getNoteReviews);

module.exports = router;


// routes/comments.js
const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { addComment, getNoteComments, deleteComment } = require('../controllers/socialController');

router.post('/', protect, addComment);
router.get('/:noteId', protect, getNoteComments);
router.delete('/:id', protect, deleteComment);

module.exports = router;


// routes/quiz.js
const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { generateQuiz, submitQuizResult, getMyResults, getLeaderboard } = require('../controllers/quizController');

router.post('/generate/:noteId', protect, generateQuiz);
router.post('/submit', protect, submitQuizResult);
router.get('/results', protect, getMyResults);
router.get('/leaderboard', getLeaderboard);

module.exports = router;
*/
