const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { uploadNote } = require('../middleware/upload');
const {
  getNotes,
  getNoteById,
  uploadNote: uploadNoteCtrl,
  updateNote,
  deleteNote,
  trackDownload,
  getTrending,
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
