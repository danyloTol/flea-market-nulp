const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { PrismaClient } = require('@prisma/client');

async function main() {
  assert.ok(process.env.TEST_DATABASE_URL, 'Set TEST_DATABASE_URL to a PostgreSQL test database.');
  const url = new URL(process.env.TEST_DATABASE_URL);
  const schema = 'seed_test_' + randomUUID().replaceAll('-', '');
  url.searchParams.set('schema', schema);
  const db = new PrismaClient({ datasourceUrl: url.href });
  const runPrisma = (...args) => execFileSync(process.execPath, [
    require.resolve('prisma/build/index.js'), ...args,
  ], { env: { ...process.env, DATABASE_URL: url.href }, stdio: 'inherit' });

  try {
    runPrisma('migrate', 'deploy');
    runPrisma('db', 'seed');
    const categories = () => db.category.findMany({ orderBy: { slug: 'asc' } });
    const before = await categories();
    assert.deepEqual(before.map(c => c.slug), ['appliances', 'clothing', 'computers', 'dorm', 'electronics', 'furniture', 'hobbies', 'music', 'other', 'shoes', 'sport', 'stationery', 'textbooks', 'transport']);
    assert.equal(await db.location.count(), 64);
    const categoryId = before[0].id;
    await db.category.update({ where: { id: categoryId }, data: { name: 'Old name' } });
    const user = await db.user.create({ data: { email: 'test@example.org', name: 'Test', passwordHash: 'fixture' } });
    const product = await db.product.create({ data: {
      title: 'Test', description: 'Test', location: 'Test', images: [], userId: user.id, categoryId,
    } });

    runPrisma('db', 'seed');
    assert.deepEqual(await categories(), before);
    assert.deepEqual(await db.user.findUniqueOrThrow({ where: { id: user.id } }), user);
    assert.deepEqual(await db.product.findUniqueOrThrow({ where: { id: product.id } }), product);
    console.log('Category reseed passed.');
  } finally {
    try {
      await db.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    } finally {
      await db.$disconnect();
    }
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
