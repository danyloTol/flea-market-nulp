import { jwtSecret } from '../config/jwt';
import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { Role } from '@prisma/client';
import prisma from '../prisma';

export interface AuthRequest extends Request {
  userId?: string;
  userEmail?: string;
  userRole?: Role;
}

interface JwtPayload {
  userId: string;
  email: string;
}

export const authenticateToken = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.startsWith('Bearer ')
    ? authHeader.split(' ')[1]
    : null;

  if (!token) {
    res.status(401).json({ message: 'Доступ заборонено: токен не надано' });
    return;
  }

  try {
    const decoded = jwt.verify(token, jwtSecret) as JwtPayload;

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        email: true,
        role: true,
        bannedAt: true,
      },
    });

    if (!user) {
      res.status(401).json({ message: 'Акаунт не знайдено або видалено' });
      return;
    }

    if (user.bannedAt) {
      res.status(403).json({ message: 'Ваш акаунт заблоковано модератором' });
      return;
    }

    req.userId = user.id;
    req.userEmail = user.email;
    req.userRole = user.role;
    next();
  } catch (error) {
    res.status(403).json({ message: 'Недійсний або прострочений токен' });
  }
};

export const requireModerator = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void => {
  if (req.userRole !== Role.MODERATOR) {
    res.status(403).json({ message: 'Доступ дозволено лише модераторам' });
    return;
  }
  next();
};