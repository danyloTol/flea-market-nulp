import multer from 'multer';
import type { RequestHandler } from 'express';

const storage = multer.memoryStorage();
const sizeLimit = 5 * 1024 * 1024;
const upload = multer({
  storage,
  limits: { fileSize: sizeLimit, files: 1, fields: 0, parts: 2 },
});

export const imageUpload: RequestHandler = (req, res, next) => {
  upload.single('image')(req, res, (error) => {
    if ((error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') ||
        (req.file && req.file.size >= sizeLimit)) {
      res.status(413).json({ message: 'Розмір фото не має перевищувати 5 МіБ.' });
      return;
    }
    if (error) {
      res.status(400).json({ message: 'Некоректне завантаження фотографії' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ message: 'Файл зображення не надано' });
      return;
    }

    const { buffer, mimetype } = req.file;
    const jpeg = mimetype === 'image/jpeg' && buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
    const png = mimetype === 'image/png' && buffer.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'));
    const webp = mimetype === 'image/webp' && buffer.toString('ascii', 0, 4) === 'RIFF'
      && buffer.toString('ascii', 8, 12) === 'WEBP';
    if (!(jpeg || png || webp)) {
      res.status(415).json({
        message: 'Підтримуються фото у форматах JPEG, PNG та WebP.',
      });
      return;
    }

    next();
  });
};
