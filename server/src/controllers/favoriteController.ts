import type { Response } from 'express';
import type { AuthRequest } from '../middleware/authMiddleware';
import prisma from '../prisma';

function fail(res: Response, error: unknown) {
  console.error('Favorites request failed:', error instanceof Error ? error.name : 'Unknown');
  res.status(500).json({ message: 'Не вдалося обробити запит до обраного' });
}

export async function getFavorites(req: AuthRequest, res: Response) {
  if (!req.userId) {
    res.status(401).json({ message: 'Неавторизовано' });
    return;
  }
  const requestedPage = Number(req.query.page);
  const requestedLimit = Number(req.query.limit);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const limit = Number.isSafeInteger(requestedLimit) && requestedLimit > 0 ? Math.min(requestedLimit, 50) : 12;
  const where = { userId: req.userId, product: { hiddenReason: null, user: { bannedAt: null } } };

  try {
    const [rows, total] = await Promise.all([
      prisma.favorite.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { productId: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          product: {
            include: {
              category: { select: { id: true, name: true, slug: true } },
              user: { select: { id: true, name: true, institute: true } },
            },
          },
        },
      }),
      prisma.favorite.count({ where }),
    ]);
    res.json({
      data: rows.map(row => row.product),
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    fail(res, error);
  }
}

function favoriteKey(req: AuthRequest, res: Response) {
  if (!req.userId) {
    res.status(401).json({ message: 'Неавторизовано' });
    return;
  }
  const { productId } = req.params;
  if (typeof productId !== 'string' || !productId.trim()) {
    res.status(400).json({ message: 'Некоректний ідентифікатор товару' });
    return;
  }
  return { userId: req.userId, productId };
}

export async function addFavorite(req: AuthRequest, res: Response) {
  const key = favoriteKey(req, res);
  if (!key) return;
  try {
    const product = await prisma.product.findFirst({
      where: { id: key.productId, status: 'ACTIVE', hiddenReason: null, user: { bannedAt: null } },
      select: { id: true },
    });
    if (!product) {
      res.status(404).json({ message: 'Оголошення недоступне' });
      return;
    }
    await prisma.favorite.createMany({ data: [key], skipDuplicates: true });
    res.sendStatus(204);
  } catch (error) {
    fail(res, error);
  }
}

export async function removeFavorite(req: AuthRequest, res: Response) {
  const key = favoriteKey(req, res);
  if (!key) return;
  try {
    await prisma.favorite.deleteMany({ where: key });
    res.sendStatus(204);
  } catch (error) {
    fail(res, error);
  }
}
