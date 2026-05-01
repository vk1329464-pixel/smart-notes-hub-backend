const Note = require('../models/Note');
const { Quiz, QuizResult } = require('../models/index');

// ── Gemini API helper ─────────────────────────────────────────────────────────
const generateWithGemini = async (prompt) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY not set');

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.7, maxOutputTokens: 2000 },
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

// ── Parse JSON safely ─────────────────────────────────────────────────────────
const parseJSON = (text) => {
  const clean = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
  try {
    return JSON.parse(clean);
  } catch {
    const match = clean.match(/\{[\s\S]*\}/);
    if (match) return JSON.parse(match[0]);
    throw new Error('Could not parse AI response as JSON');
  }
};

// ── GET note content helper ───────────────────────────────────────────────────
const getNoteContent = (note) =>
  note.content || note.description || note.aiSummary || note.title;

// POST /api/quiz/generate/:noteId
const generateQuiz = async (req, res, next) => {
  try {
    const note = await Note.findById(req.params.noteId);
    if (!note) return res.status(404).json({ error: 'Note not found.' });

    const existing = await Quiz.findOne({
      noteId: note._id,
      generatedAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
    });
    if (existing) return res.json({ quiz: existing });

    const content = getNoteContent(note);

    const prompt = `You are an academic quiz generator. Based on the following notes, generate exactly 10 multiple-choice questions.

Topic: ${note.title}
Subject: ${note.subject}
Content: ${content}

Return ONLY valid JSON in this exact format (no markdown, no explanation):
{
  "questions": [
    {
      "question": "Question text here?",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "explanation": "Brief explanation."
    }
  ]
}`;

    const raw = await generateWithGemini(prompt);
    const parsed = parseJSON(raw);

    if (!parsed.questions || !Array.isArray(parsed.questions)) {
      throw new Error('Invalid quiz format from AI');
    }

    const quiz = await Quiz.create({ noteId: note._id, questions: parsed.questions });

    // Also generate AI summary if not present
    if (!note.aiSummary) {
      try {
        const summaryPrompt = `Summarize these academic notes in simple, easy-to-understand language in 4-5 sentences. Use simple words a student can understand:\n\nTitle: ${note.title}\nSubject: ${note.subject}\nContent: ${content}`;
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

// POST /api/quiz/summary/:noteId  ── Generate/fetch AI summary
const getSummary = async (req, res, next) => {
  try {
    const note = await Note.findById(req.params.noteId);
    if (!note) return res.status(404).json({ error: 'Note not found.' });

    // Return cached summary if exists
    if (note.aiSummary) {
      return res.json({ summary: note.aiSummary });
    }

    const content = getNoteContent(note);

    const prompt = `You are a study assistant. Create a clear, simple summary of these academic notes that any student can easily understand.

Title: ${note.title}
Subject: ${note.subject}
Content: ${content}

Write the summary in simple language with:
- A brief introduction (1-2 sentences)
- Key points as bullet points (use • symbol)
- A simple conclusion (1 sentence)

Keep it concise and easy to read.`;

    const summary = await generateWithGemini(prompt);
    const trimmed = summary.trim();

    await Note.findByIdAndUpdate(note._id, { aiSummary: trimmed });

    res.json({ summary: trimmed });
  } catch (error) {
    console.error('Summary error:', error.message);
    next(error);
  }
};

// POST /api/quiz/chat  ── AI Chatbot
const chatWithAI = async (req, res, next) => {
  try {
    const { message, noteId, history = [] } = req.body;
    if (!message) return res.status(400).json({ error: 'Message is required.' });

    let systemContext = 'You are a helpful academic study assistant. Help students with their questions, explain concepts clearly in simple language, and provide study tips.';

    if (noteId) {
      try {
        const note = await Note.findById(noteId);
        if (note) {
          const content = getNoteContent(note);
          systemContext = `You are a helpful study assistant for the note titled "${note.title}" (Subject: ${note.subject}, Semester ${note.semester}).
Note content: ${content}
Help the student understand this topic. Answer questions clearly and simply. If they ask something not related to the note, still help them as a general study assistant.`;
        }
      } catch (e) {
        // continue with general context
      }
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error('GEMINI_API_KEY not set');

    // Build conversation with history
    const conversationContents = [
      // Add system context as first user message
      { role: 'user', parts: [{ text: `[System: ${systemContext}]\n\nUser: ${message}` }] },
    ];

    // If there's history, build proper conversation
    if (history.length > 0) {
      const historyContents = history.slice(-10).map((h) => ({
        role: h.role === 'user' ? 'user' : 'model',
        parts: [{ text: h.text }],
      }));
      conversationContents.splice(0, 1,
        { role: 'user', parts: [{ text: `[System: ${systemContext}]` }] },
        { role: 'model', parts: [{ text: 'Understood! I am ready to help.' }] },
        ...historyContents,
        { role: 'user', parts: [{ text: message }] },
      );
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: conversationContents,
          generationConfig: { temperature: 0.8, maxOutputTokens: 1000 },
        }),
      }
    );

    if (!response.ok) {
      const err = await response.json();
      throw new Error(`Gemini API error: ${JSON.stringify(err)}`);
    }

    const data = await response.json();
    const reply =
      data.candidates?.[0]?.content?.parts?.[0]?.text ||
      'Sorry, I could not generate a response. Please try again.';

    res.json({ reply });
  } catch (error) {
    console.error('Chatbot error:', error.message);
    next(error);
  }
};

module.exports = {
  generateQuiz,
  submitQuizResult,
  getMyResults,
  getLeaderboard,
  getSummary,
  chatWithAI,
};
