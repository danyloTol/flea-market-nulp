import type { Response } from 'express';
import type { AuthRequest } from '../middleware/authMiddleware';
import prisma from '../prisma';

type ProfilePatch = {
  name?: string; telegram?: string | null; institute?: string | null;
  showEmail?: boolean; showTelegram?: boolean;
};

function parseProfile(body: unknown): ProfilePatch | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const patch: ProfilePatch = {};
  for (const [key, raw] of Object.entries(body)) {
    if (key === 'showEmail' || key === 'showTelegram') {
      if (typeof raw !== 'boolean') return null;
      patch[key] = raw;
      continue;
    }
    if (key !== 'name' && key !== 'telegram' && key !== 'institute') return null;
    if (raw !== null && typeof raw !== 'string') return null;
    const value = raw?.trim() ?? '';
    if (/\p{Cc}/u.test(value)) return null;
    if (key === 'name') {
      if (!value || [...value].length > 80) return null;
      patch.name = value;
    } else if (key === 'institute') {
      if ([...value].length > 120) return null;
      patch.institute = value || null;
    } else {
      const username = value.match(/^(?:@|https?:\/\/(?:t\.me|telegram\.me)\/)?([a-z][a-z0-9_]{4,31})\/?$/i)?.[1];
      if (value && !username) return null;
      patch.telegram = username ? '@' + username : null;
    }
  }
  return Object.keys(patch).length ? patch : null;
}

export const updateProfile = async (req: AuthRequest, res: Response): Promise<void> => {
  if (!req.userId) {
    res.status(401).json({ message: 'Потрібно увійти в акаунт' });
    return;
  }
  const data = parseProfile(req.body);
  if (!data) {
    res.status(400).json({ message: 'Перевірте ім’я, Telegram та інститут' });
    return;
  }
  try {
    const profile = await prisma.user.update({
      where: { id: req.userId, bannedAt: null },
      data,
      select: {
        id: true, name: true, email: true, telegram: true,
        institute: true, createdAt: true, role: true, avatarUrl: true,
        showEmail: true, showTelegram: true,
      },
    });
    res.json(profile);
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'P2025') {
      res.status(404).json({ message: 'Профіль недоступний' });
      return;
    }
    res.status(500).json({ message: 'Не вдалося оновити профіль' });
  }
};
