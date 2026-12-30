import type { Response } from 'express';
import type { AuthRequest } from '../middleware/authMiddleware';
import { uploadMedia } from '../services/media';

export async function uploadImage(req: AuthRequest, res: Response): Promise<void> {
  if (!req.userId) { res.sendStatus(401); return; }
  if (!req.file) {
    res.status(400).json({ message: 'Оберіть фотографію' });
    return;
  }
  try {
    res.json(await uploadMedia(req.userId, req.file.buffer, false));
  } catch {
    res.status(502).json({ message: 'Не вдалося завантажити фото. Спробуйте ще раз.' });
  }
}
