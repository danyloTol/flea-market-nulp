import { configureApi, apiError } from './middleware/apiPolicy';
import { requestCleanup } from './services/media';
import express, { Request, Response } from 'express';
import dotenv from 'dotenv';
import productRoutes from './routes/productRoutes';
import favoriteRoutes from './routes/favoriteRoutes';
import authRoutes from './routes/authRoutes';
import userRoutes from './routes/userRoutes';
import categoryRoutes from './routes/categoryRoutes';
import uploadRoutes from './routes/uploadRoutes';
import moderationRoutes from './routes/moderationRoutes';
import docsRoutes from './docs/router';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

configureApi(app);

app.use('/api', (req, res, next) => {
  if (['DELETE', 'PATCH', 'PUT'].includes(req.method)) {
    res.once('finish', () => {
      if (res.statusCode < 300) void requestCleanup();
    });
  }
  next();
});
app.use('/api', docsRoutes);
app.use('/api/products', productRoutes);
app.use('/api/favorites', favoriteRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/moderation', moderationRoutes);

app.get('/api/health', (req: Request, res: Response) => {
  res.json({ status: 'ok', message: 'FleaMarket NULP Server is running!' });
});

app.use((_req, res) => { res.status(404).json({ message: 'Маршрут не знайдено.' }); });
app.use(apiError);

app.listen(PORT, (error?: Error) => {
  if (error) {
    console.error(`Failed to listen on port ${PORT}:`, error);
    process.exitCode = 1;
    return;
  }
  void requestCleanup();
  setInterval(requestCleanup, 30 * 60000).unref();
  console.log(`🚀 Server started on http://localhost:${PORT}`);
});
