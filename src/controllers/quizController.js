const Note = require('../models/Note');
const { Quiz, QuizResult } = require('../models/index');

// ── Gemini API helper ─────────────────────────────────────────────────────────
const generateWithGemini = async (prompt) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY not set');

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 2000,
        },
      }),
    }
  );

  if (!response.ok) {
    const err = await response.json();
    throw new Error(`Gemini API error: ${JSON.stringify(err)}`);
  }

  const data = await response.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text || '';
};

// ── Parse JSON from AI response ───────────────────────────────────────────────
const parseJSON = (text) => {
  // Remove markdown code blocks if present
  const clean = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
  try {
    return JSON.parse(clean);
  } catch {
    // Try to extract JSON object
    const match = clean.match(/\{[\s\S]*\}/);
    if (match) return JSON.parse(match[0]);
    throw new Error('Could not parse AI response as JSON');
  }
};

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

    const contentToSummarise =
      note.content || note.aiSummary || note.description || note.title;

    const prompt = `You are an academic quiz generator. Based on the following notes, generate exactly 10 multiple-choice questions.

Topic: ${note.title}
Subject: ${note.subject}
Content: ${contentToSummarise}

Return ONLY valid JSON in this exact format (no markdown, no explanation, no code blocks):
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

    const raw = await generateWithGemini(prompt);
    const parsed = parseJSON(raw);

    if (!parsed.questions || !Array.isArray(parsed.questions)) {
      throw new Error('Invalid quiz format from AI');
    }

    const quiz = await Quiz.create({
      noteId: note._id,
      questions: parsed.questions,
    });

    // Generate AI summary if not present
    if (!note.aiSummary) {
      try {
        const summaryPrompt = `Summarize these academic notes in 3-4 sentences:\n\n${contentToSummarise}`;
        const summary = await generateWithGemini(summaryPrompt);
        await Note.findByIdAndUpdate(note._id, { aiSummary: summary.trim() });
      } catch (e) {
        console.warn('Summary generation failed:', e.message);
      }
    }

    res.json({ quiz });
  } catch (error) {
    console.error('Quiz generation error:', error.message);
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
      result: {
        ...result.toObject(),
        percentage: Math.round((score / quiz.questions.length) * 100),
      },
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
