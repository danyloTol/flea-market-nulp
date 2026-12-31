import type { PrismaClient } from '@prisma/client';

export const categoriesData = [
  { name: 'Книги та навчальні матеріали', slug: 'textbooks' },
  { name: 'Канцелярія', slug: 'stationery' },
  { name: 'Електроніка', slug: 'electronics' },
  { name: 'Комп’ютери та комплектуючі', slug: 'computers' },
  { name: 'Побутова техніка', slug: 'appliances' },
  { name: 'Для гуртожитку', slug: 'dorm' },
  { name: 'Меблі та інтер’єр', slug: 'furniture' },
  { name: 'Одяг та аксесуари', slug: 'clothing' },
  { name: 'Взуття', slug: 'shoes' },
  { name: 'Спорт і відпочинок', slug: 'sport' },
  { name: 'Музичні інструменти', slug: 'music' },
  { name: 'Хобі та творчість', slug: 'hobbies' },
  { name: 'Транспорт', slug: 'transport' },
  { name: 'Інше', slug: 'other' },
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
