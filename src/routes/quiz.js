const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const {
  generateQuiz,
  submitQuizResult,
  getMyResults,
  getLeaderboard,
  getSummary,
  chatWithAI,
} = require('../controllers/quizController');

router.post('/generate/:noteId', protect, generateQuiz);
router.post('/submit', protect, submitQuizResult);
router.get('/results', protect, getMyResults);
router.get('/leaderboard', getLeaderboard);
router.get('/summary/:noteId', protect, getSummary);
router.post('/chat', protect, chatWithAI);

module.exports = router;
