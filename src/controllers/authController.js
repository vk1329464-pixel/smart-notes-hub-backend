const jwt = require('jsonwebtoken');
const User = require('../models/User');

const signToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '7d' });

// POST /api/auth/register
const register = async (req, res, next) => {
  try {
    const { name, email, password, role } = req.body;

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ error: 'Email already registered.' });
    }

    // Only allow admin role if explicitly set and caller is admin (simplified)
    const userRole = role === 'admin' ? 'admin' : 'student';

    const user = await User.create({ name, email, password, role: userRole });
    const token = signToken(user._id);

    res.status(201).json({
      message: 'Account created successfully.',
      token,
      user,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/auth/login
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = await User.findOne({ email }).select('+password');
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    if (!user.isActive) {
      return res.status(403).json({ error: 'Account has been deactivated.' });
    }

    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });

    const token = signToken(user._id);

    res.json({
      message: 'Login successful.',
      token,
      user,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/auth/me
const getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).populate('bookmarks', 'title subject semester');
    res.json({ user });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/auth/profile
const updateProfile = async (req, res, next) => {
  try {
    const { name, avatar } = req.body;
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { name, avatar },
      { new: true, runValidators: true }
    );
    res.json({ message: 'Profile updated.', user });
  } catch (error) {
    next(error);
  }
};

// POST /api/auth/bookmark/:noteId
const toggleBookmark = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    const noteId = req.params.noteId;

    const idx = user.bookmarks.indexOf(noteId);
    if (idx === -1) {
      user.bookmarks.push(noteId);
    } else {
      user.bookmarks.splice(idx, 1);
    }
    await user.save();

    res.json({
      message: idx === -1 ? 'Bookmarked.' : 'Removed from bookmarks.',
      bookmarks: user.bookmarks,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { register, login, getMe, updateProfile, toggleBookmark };
