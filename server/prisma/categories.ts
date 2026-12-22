import type { PrismaClient } from '@prisma/client';

export const categoriesData = [
  { name: 'Навчальні матеріали', slug: 'textbooks' },
  { name: 'Для гуртожитку', slug: 'dorm' },
  { name: 'Електроніка', slug: 'electronics' },
  { name: 'Одяг та аксесуари', slug: 'clothing' },
  { name: 'Віддам безкоштовно', slug: 'free' },
];

export function seedCategories(prisma: PrismaClient) {
  return prisma.$transaction(
    categoriesData.map(({ slug, name }) =>
      prisma.category.upsert({
        where: { slug },
        update: { name },
        create: { slug, name },
      })
    )
  );
}
