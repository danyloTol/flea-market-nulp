import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcrypt';
import type { Request, Response } from 'express';
import prisma from '../prisma';
import { passwordHint, validNewPassword } from '../services/passwordPolicy';
import { refreshCookieOptions } from './authController';

const minute = 60_000;
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const buckets = new Map<string, { end: number; hits: number }>();

function limited(key: string, max: number) {
  const now = Date.now();
  let bucket = buckets.get(key);
  if (!bucket || bucket.end <= now) {
    if (buckets.size >= 10000) {
      for (const [id, entry] of buckets) if (entry.end <= now) buckets.delete(id);
      if (buckets.size >= 10000) return true;
    }
    bucket = { end: now + 15 * minute, hits: 0 };
    buckets.set(key, bucket);
  }
  return ++bucket.hits > max;
}

function mailSettings() {
  const key = process.env.RESEND_API_KEY?.trim();
  const from = process.env.RESEND_FROM?.trim();
  try {
    const url = new URL(process.env.APP_ORIGIN ?? '');
    const local = ['localhost', '127.0.0.1'].includes(url.hostname) && process.env.NODE_ENV !== 'production';
    if (key && from && (url.protocol === 'https:' || (local && url.protocol === 'http:'))) {
      return { key, from, origin: url.origin };
    }
  } catch { return; }
}

async function deliver(email: string, config: NonNullable<ReturnType<typeof mailSettings>>) {
  const token = randomBytes(32).toString('hex');
  const resetHash = digest(token);
  const now = Date.now();
  const { count } = await prisma.user.updateMany({
    where: { email, bannedAt: null, OR: [
      { resetExpiresAt: null }, { resetExpiresAt: { lte: new Date(now + 14 * minute) } },
    ] },
    data: { resetHash, resetExpiresAt: new Date(now + 15 * minute) },
  });
  if (!count) return;
  const link = config.origin + '/reset-password#token=' + token;
  try {
    const result = await fetch('https://api.resend.com/emails', {
      method: 'POST', signal: AbortSignal.timeout(10000),
      headers: { Authorization: 'Bearer ' + config.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: config.from, to: [email], subject: 'Відновлення пароля FleaMarket NULP',
        text: 'Щоб встановити новий пароль, відкрийте посилання протягом 15 хвилин:\n' +
          link + '\n\nЯкщо ви не надсилали запит, проігноруйте цей лист.',
      }),
    });
    if (!result.ok) throw new Error();
  } catch {
    await prisma.user.updateMany({ where: { resetHash }, data: { resetHash: null, resetExpiresAt: null } });
    console.error('Password recovery email delivery failed');
  }
}

export function forgotPassword(req: Request, res: Response) {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[a-z0-9_+.'%-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email)) {
    res.status(400).json({ message: 'Перевірте адресу електронної пошти.' });
    return;
  }
  const config = mailSettings();
  if (!config) {
    res.status(503).json({ message: 'Відновлення пароля тимчасово недоступне.' });
    return;
  }
  // Keep database lookup and email delivery out of the public response time.
  res.status(202).json({ message: 'Якщо акаунт існує, перевірте пошту.' });
  if (limited('request:' + req.ip, 20) || limited('email:' + digest(email), 3)) return;
  void deliver(email, config).catch(() => console.error('Password recovery request failed'));
}

export async function resetPassword(req: Request, res: Response) {
  const { token, newPassword } = req.body ?? {};
  const invalid = () => { res.status(400).json({ message: 'Посилання недійсне або прострочене. Запросіть нове.' }); };
  if (limited('reset:' + req.ip, 30)) {
    res.status(429).json({ message: 'Забагато спроб. Спробуйте через 15 хвилин.' });
    return;
  }
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return invalid();
  if (!validNewPassword(newPassword)) {
    res.status(400).json({ message: passwordHint });
    return;
  }
  const resetHash = digest(token);
  try {
    const user = await prisma.user.findUnique({
      where: { resetHash, bannedAt: null, resetExpiresAt: { gt: new Date() } },
      select: { id: true, passwordHash: true },
    });
    if (!user) return invalid();
    if (await bcrypt.compare(newPassword, user.passwordHash)) {
      res.status(400).json({ message: 'Новий пароль має відрізнятися від попереднього.' });
      return;
    }
    const passwordHash = await bcrypt.hash(newPassword, 10);
    const saved = await prisma.$transaction(async tx => {
      const { count } = await tx.user.updateMany({
        where: { id: user.id, resetHash, bannedAt: null, resetExpiresAt: { gt: new Date() } },
        data: { passwordHash, resetHash: null, resetExpiresAt: null },
      });
      if (!count) return false;
      await tx.session.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
      return true;
    });
    if (!saved) return invalid();
    res.clearCookie('refreshToken', refreshCookieOptions);
    res.status(204).end();
  } catch {
    res.status(503).json({ message: 'Не вдалося змінити пароль. Спробуйте пізніше.' });
  }
}
