import type { Response } from 'express';
import bcrypt from 'bcrypt';
import { passwordHint, validNewPassword } from '../services/passwordPolicy';
import type { AuthRequest } from '../middleware/authMiddleware';
import prisma from '../prisma';
import { refreshCookieOptions } from './authController';
import { removeAsset } from './avatarController';

export async function deleteAccount(req: AuthRequest, res: Response): Promise<void> {
  if (!req.userId) {
    res.status(401).json({ message: 'Увійдіть повторно' });
    return;
  }
  const { currentPassword } = req.body ?? {};
  if (typeof currentPassword !== 'string' || !currentPassword || Object.keys(req.body).length !== 1) {
    res.status(400).json({ message: 'Підтвердьте видалення поточним паролем' });
    return;
  }
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId, bannedAt: null }, select: { passwordHash: true },
    });
    if (!user || !await bcrypt.compare(currentPassword, user.passwordHash)) {
      res.status(403).json({ message: 'Неправильний поточний пароль' });
      return;
    }
    const deleted = await prisma.user.delete({
      where: { id: req.userId, bannedAt: null, passwordHash: user.passwordHash },
      select: { avatarPublicId: true },
    });
    if (deleted.avatarPublicId) await removeAsset(deleted.avatarPublicId);
    res.clearCookie('refreshToken', refreshCookieOptions);
    res.status(204).end();
  } catch {
    res.status(500).json({ message: 'Не вдалося видалити акаунт' });
  }
}

export async function changePassword(req: AuthRequest, res: Response): Promise<void> {
  const { currentPassword, newPassword } = req.body ?? {};
  if (!req.userId) {
    res.status(401).json({ message: 'Увійдіть повторно' });
    return;
  }
  if (typeof currentPassword !== 'string' || !currentPassword || Object.keys(req.body).length !== 2) {
    res.status(400).json({ message: 'Введіть поточний і новий паролі' });
    return;
  }
  if (!validNewPassword(newPassword)) {
    res.status(400).json({ message: passwordHint });
    return;
  }
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId, bannedAt: null }, select: { passwordHash: true },
    });
    if (!user || !await bcrypt.compare(currentPassword, user.passwordHash)) {
      res.status(403).json({ message: 'Неправильний поточний пароль' });
      return;
    }
    if (await bcrypt.compare(newPassword, user.passwordHash)) {
      res.status(400).json({ message: 'Новий пароль має відрізнятися від поточного' });
      return;
    }
    await prisma.user.update({
      where: { id: req.userId, bannedAt: null, passwordHash: user.passwordHash },
      data: {
        passwordHash: await bcrypt.hash(newPassword, 10),
        sessions: { updateMany: { where: { revokedAt: null }, data: { revokedAt: new Date() } } },
      },
      select: { id: true },
    });
    res.clearCookie('refreshToken', refreshCookieOptions);
    res.status(204).end();
  } catch {
    res.status(500).json({ message: 'Не вдалося змінити пароль' });
  }
}
