import { createHash, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { jwtSecret } from '../config/jwt';

export const REFRESH_TOKEN_TTL_MS = 14 * 24 * 60 * 60 * 1000;

export function generateAccessToken(userId: string, sessionId: string): string {
  return jwt.sign({ userId, sessionId }, jwtSecret, {
    algorithm: 'HS256',
    expiresIn: '15m',
  });
}

export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function generateRefreshToken() {
  const token = randomBytes(32).toString('base64url');
  return {
    token,
    refreshTokenHash: hashRefreshToken(token),
    expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
  };
}
