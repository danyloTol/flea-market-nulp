import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import { PrismaClient } from '@prisma/client';
import { assertDemoAllowed, seedDemo } from './demo';

async function main() {
  assertDemoAllowed(process.env.NODE_ENV, process.argv.slice(2));
  const prisma = new PrismaClient();
  try {
    const { count } = await seedDemo(prisma, await bcrypt.hash(randomUUID(), 10));
    console.log('Demo listings added:', count);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error && error.constructor === Error
    ? error.message
    : 'Demo seed failed. Check the database connection and unique constraints.');
  process.exitCode = 1;
});
