import { Response } from 'express';
import { Role } from '@prisma/client';
import prisma from '../prisma';
import { AuthRequest } from '../middleware/authMiddleware';

export const getUsers = async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    const users = await prisma.user.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        bannedAt: true,
        banReason: true,
        createdAt: true,
        _count: {
          select: { products: true },
        },
      },
    });

    res.status(200).json({ users });
  } catch (error) {
    console.error('Помилка отримання списку користувачів:', error instanceof Error ? error.name : 'Unknown');
    res.status(500).json({ message: 'Помилка сервера при отриманні користувачів' });
  }
};

export const setUserBan = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { banned } = req.body ?? {};
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (banned && (!reason || reason.length > 500)) {
      res.status(400).json({ message: 'Вкажіть причину блокування до 500 символів' });
      return;
    }

    if (typeof id !== 'string' || !id.trim()) {
      res.status(400).json({ message: 'Некоректний ID користувача' });
      return;
    }

    if (typeof banned !== 'boolean') {
      res.status(400).json({ message: 'Передайте { "banned": true } або { "banned": false }' });
      return;
    }

    if (id === req.userId) {
      res.status(403).json({ message: 'Неможливо заблокувати або розблокувати власний акаунт' });
      return;
    }

    const targetUser = await prisma.user.findUnique({
      where: { id },
      select: { id: true, role: true },
    });

    if (!targetUser) {
      res.status(404).json({ message: 'Користувача не знайдено' });
      return;
    }

    if (targetUser.role === Role.MODERATOR) {
      res.status(403).json({ message: 'Неможливо заблокувати іншого модератора' });
      return;
    }

    const [updatedUser] = await prisma.$transaction([prisma.user.update({
      where: { id, role: Role.USER },
      data: { bannedAt: banned ? new Date() : null, banReason: banned ? reason : null,
        ...(banned ? { resetHash: null, resetExpiresAt: null } : {}) },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        bannedAt: true,
        banReason: true,
      },
    }), prisma.moderationAction.create({ data: {
      moderatorId: req.userId!, action: banned ? 'BAN' : 'UNBAN', targetId: id, reason: banned ? reason : null,
    } })]);

    res.status(200).json({
      message: banned ? 'Користувача заблоковано' : 'Користувача розблоковано',
      user: updatedUser,
    });
  } catch (error) {
    console.error('Помилка зміни статусу бану:', error instanceof Error ? error.name : 'Unknown');
    res.status(500).json({ message: 'Помилка сервера при оновленні статусу бану' });
  }
};

export const deleteUser = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    if (typeof id !== 'string' || !id.trim()) {
      res.status(400).json({ message: 'Некоректний ID користувача' });
      return;
    }

    if (id === req.userId) {
      res.status(403).json({ message: 'Неможливо видалити власний акаунт' });
      return;
    }

    const targetUser = await prisma.user.findUnique({
      where: { id },
      select: { id: true, role: true },
    });

    if (!targetUser) {
      res.status(404).json({ message: 'Користувача не знайдено' });
      return;
    }

    if (targetUser.role === Role.MODERATOR) {
      res.status(403).json({ message: 'Неможливо видалити іншого модератора' });
      return;
    }

    await prisma.$transaction([
      prisma.user.delete({ where: { id, role: Role.USER } }),
      prisma.moderationAction.create({ data: { moderatorId: req.userId!, action: 'DELETE_USER', targetId: id } }),
    ]);

    res.status(200).json({ message: 'Користувача та всі його оголошення видалено' });
  } catch (error) {
    console.error('Помилка видалення користувача:', error instanceof Error ? error.name : 'Unknown');
    res.status(500).json({ message: 'Помилка сервера при видаленні користувача' });
  }
};
