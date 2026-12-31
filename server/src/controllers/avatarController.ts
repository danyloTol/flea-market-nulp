import type { Response } from 'express';
import type { AuthRequest } from '../middleware/authMiddleware';
import prisma from '../prisma';
import { uploadMedia } from '../services/media';

export async function changeAvatar(req: AuthRequest, res: Response): Promise<void> {
  if (!req.userId) {
    res.status(401).json({ message: 'Потрібно увійти в акаунт' });
    return;
  }
  const ownerId = req.userId;
  let next: { avatarUrl: string; avatarPublicId: string } | null = null;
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
        const media = await uploadMedia(ownerId, req.file.buffer, true);
        next = { avatarUrl: media.url, avatarPublicId: media.publicId };
      } catch {
        res.status(502).json({ message: 'Не вдалося завантажити аватарку' });
        return;
      }
    }
    // A concurrent edit must not overwrite a newer avatar.
    const saved = await prisma.$transaction(async tx => {
      const { count } = await tx.user.updateMany({
        where: { ...where, avatarPublicId: current.avatarPublicId },
        data: next ?? { avatarUrl: null, avatarPublicId: null },
      });
      if (!count) return false;
      await tx.mediaAsset.updateMany({ where: { avatarOfId: ownerId }, data: { avatarOfId: null } });
      if (next) {
        await tx.mediaAsset.update({
          where: { publicId: next.avatarPublicId, ownerId, avatar: true, consumed: false },
          data: { avatarOfId: ownerId, consumed: true, dueAt: new Date(0) },
        });
      }
      return true;
    });
    if (!saved) {
      res.status(409).json({ message: 'Профіль змінився. Оновіть сторінку й повторіть спробу' });
      return;
    }
    res.json({ avatarUrl: next?.avatarUrl ?? null });
  } catch {
    res.status(500).json({ message: 'Не вдалося зберегти зміни профілю' });
  }
}
