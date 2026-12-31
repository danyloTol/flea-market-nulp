import { randomUUID } from 'node:crypto';
import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import { passwordHint, validNewPassword } from '../services/passwordPolicy';
import { generateAccessToken, generateRefreshToken, hashRefreshToken } from '../services/authTokens';
import prisma from '../prisma';
import { AuthRequest } from '../middleware/authMiddleware';

const SALT_ROUNDS = 10;

export const refreshCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/api/auth',
} as const;

function readRefreshToken(req: Request): string | undefined {
  const cookie = req.headers.cookie?.split(';')
    .map(part => part.trim())
    .find(part => part.startsWith('refreshToken='));
  const token = cookie?.slice('refreshToken='.length);
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : undefined;
}

function prepareSession() {
  const { token, refreshTokenHash, expiresAt } = generateRefreshToken();
  return {
    refreshToken: token,
    data: { id: randomUUID(), refreshTokenHash, expiresAt },
  };
}

function issueTokens(res: Response, userId: string, session: {
  refreshToken: string;
  data: { id: string; expiresAt: Date };
}) {
  const accessToken = generateAccessToken(userId, session.data.id);
  res.set('Cache-Control', 'no-store');
  res.cookie('refreshToken', session.refreshToken, {
    ...refreshCookieOptions,
    expires: session.data.expiresAt,
  });
  return accessToken;
}

export const logout = async (req: Request, res: Response): Promise<void> => {
  res.set('Cache-Control', 'no-store');
  const token = readRefreshToken(req);
  if (token) {
    try {
      await prisma.session.updateMany({
        where: { refreshTokenHash: hashRefreshToken(token), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    } catch {
      // Keep the cookie so the client can retry revocation.
      res.status(503).json({ message: 'Не вдалося завершити сесію. Спробуйте ще раз.' });
      return;
    }
  }
  res.clearCookie('refreshToken', refreshCookieOptions);
  res.status(204).end();
};

export const refresh = async (req: Request, res: Response): Promise<void> => {
  res.set('Cache-Control', 'no-store');
  const token = readRefreshToken(req);
  const invalidSession = { message: 'Сесія недійсна або завершена. Увійдіть знову.' };
  if (!token) {
    res.status(401).json(invalidSession);
    return;
  }

  try {
    const next = generateRefreshToken();
    // Consume the old hash atomically, keeping the original session deadline.
    const [session] = await prisma.session.updateManyAndReturn({
      where: {
        refreshTokenHash: hashRefreshToken(token),
        revokedAt: null,
        expiresAt: { gt: new Date() },
        user: { bannedAt: null },
      },
      data: { refreshTokenHash: next.refreshTokenHash },
      select: { id: true, userId: true, expiresAt: true },
    });
    if (!session) {
      // A concurrent request may already have set the replacement cookie.
      res.status(401).json(invalidSession);
      return;
    }
    const accessToken = issueTokens(res, session.userId, {
      refreshToken: next.token,
      data: session,
    });
    res.json({ token: accessToken });
  } catch {
    res.status(500).json({ message: 'Не вдалося оновити сесію.' });
  }
};

export const register = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password, name, telegram, institute } = req.body ?? {};

    if (typeof email !== 'string' || email.length > 254 || !/^[a-z0-9_+.'%-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email.trim()) ||
        typeof name !== 'string' || !name.trim() || name.trim().length > 80 ||
        [telegram, institute].some(v => v != null && (typeof v !== 'string' || v.length > 120))) {
      res.status(400).json({
        message: "Обов'язкові поля: email, password, name",
      });
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();

    if (!validNewPassword(password)) {
      res.status(400).json({
        message: passwordHint,
      });
      return;
    }

    const existingUser = await prisma.user.findUnique({
      where: { email: cleanEmail },
    });

    if (existingUser) {
      res.status(409).json({
        message: 'Користувач із цією електронною поштою вже зареєстрований',
      });
      return;
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    const session = prepareSession();
    const newUser = await prisma.user.create({
      data: {
        email: cleanEmail,
        passwordHash,
        sessions: { create: session.data },
        name: cleanName,
        telegram: telegram ? String(telegram).trim() : null,
        institute: institute ? String(institute).trim() : null,
      },
      select: {
        id: true,
        email: true,
        name: true,
        avatarUrl: true,
        showEmail: true, showTelegram: true,
        telegram: true,
        institute: true,
        createdAt: true,
        role: true,
      },
    });

    const token = issueTokens(res, newUser.id, session);

    res.status(201).json({
      message: 'Реєстрація успішна',
      token,
      user: newUser,
    });
  } catch (error) {
    console.error('Помилка реєстрації:', error instanceof Error ? error.name : 'Unknown');
    res.status(500).json({ message: 'Помилка сервера під час реєстрації' });
  }
};

export const login = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password } = req.body ?? {};

    if (typeof email !== 'string' || !email.trim() || email.length > 254 ||
        typeof password !== 'string' || !password || password.length > 1024) {
      res.status(400).json({ message: 'Введіть email та пароль' });
      return;
    }

    const cleanEmail = email.trim().toLowerCase();

    const user = await prisma.user.findUnique({
      where: { email: cleanEmail },
    });

    if (!user) {
      res.status(401).json({ message: 'Невірний email або пароль' });
      return;
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);

    if (!isPasswordValid) {
      res.status(401).json({ message: 'Невірний email або пароль' });
      return;
    }

    if (user.bannedAt) {
      res.status(403).json({ message: 'Ваш акаунт заблоковано модератором' });
      return;
    }

    const session = prepareSession();
    await prisma.session.create({ data: { ...session.data, userId: user.id } });
    // Password changes can finish while bcrypt is verifying the old password.
    const stillValid = await prisma.user.findUnique({
      where: { id: user.id, passwordHash: user.passwordHash, bannedAt: null },
      select: { id: true },
    });
    if (!stillValid) {
      await prisma.session.deleteMany({ where: { id: session.data.id } });
      res.status(401).json({ message: 'Дані акаунта змінилися. Увійдіть повторно' });
      return;
    }
    const token = issueTokens(res, user.id, session);

    res.status(200).json({
      message: 'Успішний вхід',
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        avatarUrl: user.avatarUrl,
        telegram: user.telegram,
        institute: user.institute,
        role: user.role,  
      },
    });
  } catch (error) {
    console.error('Помилка входу:', error instanceof Error ? error.name : 'Unknown');
    res.status(500).json({ message: 'Помилка сервера під час входу' });
  }
};

export const getMe = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (!req.userId) {
      res.status(401).json({ message: 'Неавторизовано' });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      select: {
        id: true,
        email: true,
        name: true,
        avatarUrl: true,
        showEmail: true, showTelegram: true,
        telegram: true,
        institute: true,
        createdAt: true,
        role: true,
      },
    });

    if (!user) {
      res.status(404).json({ message: 'Користувача не знайдено' });
      return;
    }

    res.status(200).json(user);
  } catch (error) {
    console.error('Помилка отримання профілю:', error instanceof Error ? error.name : 'Unknown');
    res.status(500).json({ message: 'Помилка сервера' });
  }
};
