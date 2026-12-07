import { Router } from 'express';
import prisma from '../prisma';

const router = Router();

router.get('/', async (_req, res) => {
  try {
    const categories = await prisma.category.findMany({
      select: { id: true, name: true, slug: true },
      orderBy: { name: 'asc' },
    });
    res.json({ data: categories });
  } catch (error) {
    console.error('Failed to load categories:', error);
    res.status(500).json({ message: 'Не вдалося отримати категорії' });
  }
});

export default router;
