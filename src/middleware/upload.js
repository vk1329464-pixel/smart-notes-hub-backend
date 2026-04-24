const multer = require('multer');
const multerS3 = require('multer-s3');
const { s3Client } = require('../config/s3');
const path = require('path');

const ALLOWED_FILE_TYPES = {
  notes: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'text/plain'],
  audio: ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/m4a'],
};

const fileFilter = (allowedTypes) => (req, file, cb) => {
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error(`File type ${file.mimetype} not allowed.`), false);
  }
};

const createUploader = (folder, allowedTypes, maxSizeMB = 20) =>
  multer({
    storage: multerS3({
      s3: s3Client,
      bucket: process.env.AWS_BUCKET_NAME,
      acl: 'public-read',
      contentType: multerS3.AUTO_CONTENT_TYPE,
      key: (req, file, cb) => {
        const uniqueName = `${folder}/${Date.now()}-${Math.round(Math.random() * 1e9)}${path.extname(file.originalname)}`;
        cb(null, uniqueName);
      },
    }),
    limits: { fileSize: maxSizeMB * 1024 * 1024 },
    fileFilter: fileFilter(allowedTypes),
  });

const uploadNote = createUploader('notes', ALLOWED_FILE_TYPES.notes, 20);
const uploadAudio = createUploader('audio', ALLOWED_FILE_TYPES.audio, 50);

module.exports = { uploadNote, uploadAudio };
