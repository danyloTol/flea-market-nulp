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

  let decoded: jwt.JwtPayload | string;
  try {
    decoded = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] });
  } catch {
    res.status(401).json({ message: 'Недійсний або прострочений токен' });
    return;
  }

  if (typeof decoded === 'string' || typeof decoded.exp !== 'number' ||
      typeof decoded.userId !== 'string' || !decoded.userId ||
      typeof decoded.sessionId !== 'string' || !decoded.sessionId) {
    res.status(401).json({ message: 'Недійсний токен' });
    return;
  }

  try {
    const session = await prisma.session.findFirst({
      where: {
        id: decoded.sessionId,
        userId: decoded.userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: {
        user: { select: { id: true, email: true, role: true, bannedAt: true } },
      },
    });

    if (!session) {
      res.status(401).json({ message: 'Сесія недійсна або завершена' });
      return;
    }

    const { user } = session;
    if (user.bannedAt) {
      res.status(403).json({ message: 'Ваш акаунт заблоковано модератором' });
      return;
    }

    req.userId = user.id;
    req.userEmail = user.email;
    req.userRole = user.role;
  } catch {
    res.status(503).json({ message: 'Не вдалося перевірити сесію' });
    return;
  }
  next();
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