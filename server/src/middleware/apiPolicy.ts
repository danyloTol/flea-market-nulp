import express, { type ErrorRequestHandler, type Express } from 'express';
import cors from 'cors';
import { limited } from '../services/rateLimit';

export function configureApi(app: Express) {
  app.disable('x-powered-by');
  const origins = new Set([process.env.APP_ORIGIN, process.env.API_ORIGIN]
    .filter((v): v is string => !!v?.trim()).map(v => new URL(v).origin));
  if (process.env.NODE_ENV !== 'production') {
    for (const host of ['localhost', '127.0.0.1']) {
      origins.add('http://' + host + ':5173');
      origins.add('http://' + host + ':' + (process.env.PORT || '5000'));
    }
  }
  if (process.env.TRUSTED_PROXIES?.trim()) app.set('trust proxy', process.env.TRUSTED_PROXIES.trim());

  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': 'no-store',
    });
    const origin = req.get('Origin');
    res.vary('Origin');
    if (origin && !origins.has(origin) && !['GET', 'HEAD'].includes(req.method)) {
      res.status(403).json({ message: 'Запити з цього сайту заборонено.' });
      return;
    }
    next();
  });
  app.use(cors({ origin: [...origins], credentials: true }));
  app.use('/api', (req, res, next) => {
    const path = req.path.toLowerCase().replace(/\/+$/, '');
    const auth = ['/auth/login', '/auth/register', '/users/me/password'].includes(path);
    const upload = ['/upload', '/users/me/avatar'].includes(path);
    if (!['GET', 'HEAD'].includes(req.method) && (auth || upload || path === '/moderation/reports') &&
        limited('write:' + path + ':' + req.ip, upload ? 60 : path === '/auth/register' ? 5 : 20)) {
      res.set('Retry-After', '900').status(429).json({ message: 'Забагато запитів. Спробуйте пізніше.' });
      return;
    }
    next();
  });
  app.use(express.json({ limit: '32kb', inflate: false }));
}

export const apiError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  const status = [400, 413, 415].includes(error?.status) ? error.status : 500;
  if (status === 500) console.error('Unhandled API error', error instanceof Error ? error.name : 'Unknown');
  res.status(status).json({ message: status === 413 ? 'Запит завеликий.'
    : status === 415 ? 'Непідтримуваний формат запиту.'
    : status === 400 ? 'Некоректний запит.' : 'Внутрішня помилка сервера.' });
};
