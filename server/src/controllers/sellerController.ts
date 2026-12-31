import type { Request, Response } from 'express';
import prisma from '../prisma';

export async function getSeller(req: Request, res: Response) {
  const sort = req.query.sort ?? 'newest';
  if (sort !== 'newest' && sort !== 'asc' && sort !== 'desc') {
    res.status(400).json({ message: 'Некоректне сортування' });
    return;
  }
  const limit = 12;
  const page = Number(req.query.page ?? 1);
  const id = req.params.id;
  if (typeof id !== 'string' || !Number.isSafeInteger(page) || page < 1 || page > 1000000) {
    res.status(400).json({ message: 'Некоректний номер сторінки' });
    return;
  }
  try {
    const where = { status: 'ACTIVE' as const, hiddenReason: null };
    const seller = await prisma.user.findUnique({
      where: { id, bannedAt: null },
      select: {
        id: true, name: true, avatarUrl: true, institute: true, createdAt: true,
        _count: { select: { products: { where } } },
        products: {
          where, orderBy: [...(sort === 'newest' ? [] : [{ price: sort as 'asc' | 'desc' }]), { createdAt: 'desc' }, { id: 'desc' }],
          skip: (page - 1) * limit, take: limit,
          include: { category: true },
        },
      },
    });
    if (!seller) {
      res.status(404).json({ message: 'Профіль продавця недоступний' });
      return;
    }
    const { products, _count, ...profile } = seller;
    const total = _count.products;
    res.json({ profile, data: products, pagination: { total, limit, page, totalPages: Math.ceil(total / limit) } });
  } catch {
    res.status(500).json({ message: 'Не вдалося завантажити профіль продавця' });
  }
}
