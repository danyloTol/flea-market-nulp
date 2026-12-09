import { Response } from 'express';
import { Role } from '@prisma/client';
import prisma from '../prisma';
import { AuthRequest } from '../middleware/authMiddleware';

// GET /api/moderation/users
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
        createdAt: true,
        _count: {
          select: { products: true },
        },
      },
    });

    res.status(200).json({ users });
  } catch (error) {
    console.error('Помилка отримання списку користувачів:', error);
    res.status(500).json({ message: 'Помилка сервера при отриманні користувачів' });
  }
};

// PATCH /api/moderation/users/:id/ban
export const setUserBan = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { banned } = req.body ?? {};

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

    const updatedUser = await prisma.user.update({
      where: { id },
      data: { bannedAt: banned ? new Date() : null },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        bannedAt: true,
      },
    });

    res.status(200).json({
      message: banned ? 'Користувача заблоковано' : 'Користувача розблоковано',
      user: updatedUser,
    });
  } catch (error) {
    console.error('Помилка зміни статусу бану:', error);
    res.status(500).json({ message: 'Помилка сервера при оновленні статусу бану' });
  }
};

// DELETE /api/moderation/users/:id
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

    await prisma.user.delete({ where: { id } });

    res.status(200).json({ message: 'Користувача та всі його оголошення видалено' });
  } catch (error) {
    console.error('Помилка видалення користувача:', error);
    res.status(500).json({ message: 'Помилка сервера при видаленні користувача' });
  }
};