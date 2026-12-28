import type { Response } from 'express';
import type { AuthRequest } from '../middleware/authMiddleware';
import cloudinary from '../config/cloudinary';
import prisma from '../prisma';

function uploadAvatar(buffer: Buffer) {
  return new Promise<{ avatarUrl: string; avatarPublicId: string }>((resolve, reject) => {
    const folder = process.env.CLOUDINARY_FOLDER?.trim() || 'flea-market-portfolio';
    const stream = cloudinary.uploader.upload_stream({
      asset_folder: folder + '/avatars',
      transformation: [{ width: 512, height: 512, crop: 'fill', gravity: 'auto' }],
    }, (error, result) => {
      if (error || !result?.secure_url || !result.public_id) return reject(error);
      resolve({ avatarUrl: result.secure_url, avatarPublicId: result.public_id });
    });
    stream.on('error', reject);
    stream.end(buffer);
  });
}

export async function removeAsset(id: string) {
  try {
    const { result } = await cloudinary.uploader.destroy(id, { invalidate: true });
    if (result !== 'ok' && result !== 'not found') throw new Error('Unexpected destroy response');
  } catch {
    console.warn('Avatar cleanup failed for asset', id);
  }
}

export async function changeAvatar(req: AuthRequest, res: Response): Promise<void> {
  if (!req.userId) {
    res.status(401).json({ message: 'Потрібно увійти в акаунт' });
    return;
  }
  let next = null;
  try {
    const where = { id: req.userId, bannedAt: null };
    const current = await prisma.user.findUnique({ where, select: { avatarPublicId: true } });
    if (!current) {
      res.status(404).json({ message: 'Профіль недоступний' });
      return;
    }
    if (req.method === 'PUT') {
      if (!req.file) {
        res.status(400).json({ message: 'Додайте фотографію' });
        return;
      }
      try {
        next = await uploadAvatar(req.file.buffer);
      } catch {
        res.status(502).json({ message: 'Не вдалося завантажити аватарку' });
        return;
      }
    }
    // A concurrent edit must not overwrite a newer avatar.
    const { count } = await prisma.user.updateMany({
      where: { ...where, avatarPublicId: current.avatarPublicId },
      data: next ?? { avatarUrl: null, avatarPublicId: null },
    });
    if (!count) {
      if (next) await removeAsset(next.avatarPublicId);
      res.status(409).json({ message: 'Профіль змінився. Оновіть сторінку й повторіть спробу' });
      return;
    }
    if (current.avatarPublicId) await removeAsset(current.avatarPublicId);
    res.json({ avatarUrl: next?.avatarUrl ?? null });
  } catch {
    // A connection failure can leave the commit outcome unknown.
    if (next) console.warn('Verify avatar reference before cleanup', next.avatarPublicId);
    res.status(500).json({ message: 'Не вдалося зберегти зміни профілю' });
  }
}
