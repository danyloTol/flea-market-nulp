import { Router } from 'express';
import prisma from '../prisma';

const router = Router();

router.get('/', async (req, res) => {
  try {
    const categories = await prisma.category.findMany({
      select: { id: true, name: true, slug: true },
      orderBy: { name: 'asc' },
    });
    if (req.query.catalog !== '1') return res.json({ data: categories });
    const [locations, used] = await Promise.all([
      prisma.location.findMany({ orderBy: { position: 'asc' } }),
      prisma.product.groupBy({
        by: ['location'], where: { status: 'ACTIVE', hiddenReason: null, user: { bannedAt: null } },
        orderBy: { location: 'asc' },
      }),
    ]);
    const known = new Set(locations.map(row => row.name));
    const legacy = used.map(row => row.location).filter(name => !known.has(name));
    return res.json({ data: categories, locations, legacy });
  } catch (error) {
    console.error('Failed to load categories:', error instanceof Error ? error.name : 'Unknown');
    res.status(500).json({ message: 'Не вдалося отримати категорії' });
  }
});

export default router;
