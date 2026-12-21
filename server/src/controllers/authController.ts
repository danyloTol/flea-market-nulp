import { randomUUID } from 'node:crypto';
import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import { generateAccessToken, generateRefreshToken } from '../services/authTokens';
import prisma from '../prisma';
import { AuthRequest } from '../middleware/authMiddleware';

const SALT_ROUNDS = 10;

function prepareSession() {
  const { token, refreshTokenHash, expiresAt } = generateRefreshToken();
  return {
    refreshToken: token,
    data: { id: randomUUID(), refreshTokenHash, expiresAt },
  };
}

function issueTokens(res: Response, userId: string, session: ReturnType<typeof prepareSession>) {
  const accessToken = generateAccessToken(userId, session.data.id);
  res.set('Cache-Control', 'no-store');
  res.cookie('refreshToken', session.refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api/auth',
    expires: session.data.expiresAt,
  });
  return accessToken;
}

// 1. Реєстрація нового студента (POST /api/auth/register)
export const register = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password, name, telegram, institute } = req.body;

    // Валідація обов'язкових полів
    if (!email || !password || !name) {
      res.status(400).json({
        message: "Обов'язкові поля: email, password, name",
      });
      return;
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const cleanName = String(name).trim();

    if (password.length < 6) {
      res.status(400).json({
        message: 'Пароль повинен містити щонайменше 6 символів',
      });
      return;
    }

    // Перевірка унікальності email
    const existingUser = await prisma.user.findUnique({
      where: { email: cleanEmail },
    });

    if (existingUser) {
      res.status(409).json({
        message: 'Користувач із цією електронною поштою вже зареєстрований',
      });
      return;
    }

    // Хешування пароля
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    // Створення в базі даних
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
        telegram: true,
        institute: true,
        createdAt: true,
        role: true,
      },
    });

    // Генерація JWT
    const token = issueTokens(res, newUser.id, session);

    res.status(201).json({
      message: 'Реєстрація успішна',
      token,
      user: newUser,
    });
  } catch (error) {
    console.error('Помилка реєстрації:', error);
    res.status(500).json({ message: 'Помилка сервера під час реєстрації' });
  }
};

// 2. Вхід користувача (POST /api/auth/login)
export const login = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      res.status(400).json({ message: 'Введіть email та пароль' });
      return;
    }

    const cleanEmail = String(email).trim().toLowerCase();

    // Пошук користувача
    const user = await prisma.user.findUnique({
      where: { email: cleanEmail },
    });

    if (!user) {
      res.status(401).json({ message: 'Невірний email або пароль' });
      return;
    }

    // Перевірка пароля
    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);

    if (!isPasswordValid) {
      res.status(401).json({ message: 'Невірний email або пароль' });
      return;
    }

    if (user.bannedAt) {
      res.status(403).json({ message: 'Ваш акаунт заблоковано модератором' });
      return;
    }

    // Генерація JWT
    const session = prepareSession();
    await prisma.session.create({ data: { ...session.data, userId: user.id } });
    const token = issueTokens(res, user.id, session);

    res.status(200).json({
      message: 'Успішний вхід',
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        telegram: user.telegram,
        institute: user.institute,
        role: user.role,  
      },
    });
  } catch (error) {
    console.error('Помилка входу:', error);
    res.status(500).json({ message: 'Помилка сервера під час входу' });
  }
};

// 3. Отримання поточного профілю за токеном (GET /api/auth/me)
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
    console.error('Помилка отримання профілю:', error);
    res.status(500).json({ message: 'Помилка сервера' });
  }
};