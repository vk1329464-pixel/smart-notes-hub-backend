const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const {
  addComment,
  getNoteComments,
  deleteComment,
} = require('../controllers/socialController');

router.post('/', protect, addComment);
router.get('/:noteId', protect, getNoteComments);
router.delete('/:id', protect, deleteComment);

module.exports = router;
