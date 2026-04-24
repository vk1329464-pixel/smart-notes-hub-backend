const OpenAI = require('openai');
const Note = require('../models/Note');
const { Quiz, QuizResult } = require('../models/index');

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// POST /api/quiz/generate/:noteId
const generateQuiz = async (req, res, next) => {
  try {
    const note = await Note.findById(req.params.noteId);
    if (!note) return res.status(404).json({ error: 'Note not found.' });

    // Check if quiz already exists and is recent (within 24h)
    const existing = await Quiz.findOne({
      noteId: note._id,
      generatedAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
    });
    if (existing) return res.json({ quiz: existing });

    // Build content prompt
    const contentToSummarise = note.content || note.aiSummary || note.description || note.title;

    const prompt = `You are an academic quiz generator. Based on the following notes, generate exactly 10 multiple-choice questions.

Topic: ${note.title}
Subject: ${note.subject}
Content: ${contentToSummarise}

Return ONLY valid JSON in this exact format (no markdown, no explanation):
{
  "questions": [
    {
      "question": "Question text here?",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "explanation": "Brief explanation of why this is correct."
    }
  ]
}`;

    const completion = await openai.chat.completions.create({
      model: 'gpt-3.5-turbo',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.7,
      max_tokens: 2000,
    });

    const raw = completion.choices[0].message.content;
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      // Attempt to extract JSON if surrounded by markdown
      const match = raw.match(/\{[\s\S]*\}/);
      if (!match) throw new Error('AI returned invalid JSON.');
      parsed = JSON.parse(match[0]);
    }

    const quiz = await Quiz.create({
      noteId: note._id,
      questions: parsed.questions,
    });

    // Also generate AI summary if not present
    if (!note.aiSummary) {
      const summaryRes = await openai.chat.completions.create({
        model: 'gpt-3.5-turbo',
        messages: [
          {
            role: 'user',
            content: `Summarize these academic notes in 3-4 sentences:\n\n${contentToSummarise}`,
          },
        ],
        max_tokens: 200,
      });
      await Note.findByIdAndUpdate(note._id, {
        aiSummary: summaryRes.choices[0].message.content,
      });
    }

    res.json({ quiz });
  } catch (error) {
    next(error);
  }
};

// POST /api/quiz/submit
const submitQuizResult = async (req, res, next) => {
  try {
    const { quizId, noteId, answers, timeTaken } = req.body;

    const quiz = await Quiz.findById(quizId);
    if (!quiz) return res.status(404).json({ error: 'Quiz not found.' });

    // Calculate score
    let score = 0;
    quiz.questions.forEach((q, i) => {
      if (answers[i] === q.correctIndex) score++;
    });

    const result = await QuizResult.create({
      userId: req.user._id,
      noteId,
      quizId,
      score,
      total: quiz.questions.length,
      timeTaken,
      answers,
    });

    res.json({
      message: 'Quiz submitted.',
      result: { ...result.toObject(), percentage: Math.round((score / quiz.questions.length) * 100) },
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/quiz/results
const getMyResults = async (req, res, next) => {
  try {
    const results = await QuizResult.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .limit(20)
      .populate('noteId', 'title subject');
    res.json({ results });
  } catch (error) {
    next(error);
  }
};

// GET /api/quiz/leaderboard
const getLeaderboard = async (req, res, next) => {
  try {
    const leaderboard = await QuizResult.aggregate([
      { $group: { _id: '$userId', totalScore: { $sum: '$score' }, quizzesTaken: { $sum: 1 } } },
      { $sort: { totalScore: -1 } },
      { $limit: 20 },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
      { $unwind: '$user' },
      { $project: { 'user.name': 1, 'user.avatar': 1, totalScore: 1, quizzesTaken: 1 } },
    ]);
    res.json({ leaderboard });
  } catch (error) {
    next(error);
  }
};

module.exports = { generateQuiz, submitQuizResult, getMyResults, getLeaderboard };
