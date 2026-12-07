import 'dotenv/config';

const secret = process.env.JWT_SECRET;
if (!secret?.trim()) {
  throw new Error('JWT_SECRET is required');
}

export const jwtSecret = secret;
