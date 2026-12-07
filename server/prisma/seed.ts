import { PrismaClient } from '@prisma/client';
import { seedCategories } from './categories';

const prisma = new PrismaClient();

seedCategories(prisma)
  .then((categories) => console.log(`Seeded ${categories.length} categories.`))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
