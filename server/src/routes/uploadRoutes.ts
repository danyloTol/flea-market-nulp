import { Router } from 'express';
import multer from 'multer';
import { uploadImage } from '../controllers/uploadController';
import { authenticateToken } from '../middleware/authMiddleware';

const router = Router();

// Зберігаємо файл тимчасово в пам'яті (memoryStorage), ліміт 5 МБ
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  // Busboy reports LIMIT_FILE_SIZE as soon as this many bytes are read.
  limits: { fileSize: 5 * 1024 * 1024 },
});

// POST /api/upload
router.post('/', authenticateToken, (req, res, next) => {
  upload.single('image')(req, res, (error) => {
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ message: 'Розмір фото не має перевищувати 5 МіБ.' });
      return;
    }
    next(error);
  });
}, uploadImage);

export default router;
