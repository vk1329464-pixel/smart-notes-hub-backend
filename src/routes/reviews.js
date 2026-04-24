const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { addReview, getNoteReviews } = require('../controllers/socialController');

router.post('/', protect, addReview);
router.get('/:noteId', getNoteReviews);

module.exports = router;
