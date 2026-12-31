const assert = require('node:assert/strict')
const { test } = require('node:test')
const { require: load } = require('tsx/cjs/api')
const { assertDemoAllowed, seedDemo } = load('../prisma/demo.ts', __filename)

test('demo requires explicit confirmation and refuses production', () => {
  assert.throws(() => assertDemoAllowed(undefined, []), /confirm-demo/)
  assert.throws(() => assertDemoAllowed(' Production ', ['--confirm-demo']), /disabled/)
  assertDemoAllowed('development', ['--confirm-demo'])
})

function fixture() {
  const users = [{ id: 'owner', email: 'student@lpnu.ua' }]
  const categories = [{ id: 'existing', slug: 'textbooks', name: 'Custom title' }]
  const products = [{ id: 'original', userId: 'owner' }]
  const tx = {
    user: {
      upsert({ where, create, update }) {
        assert.deepEqual(update, {})
        const existing = users.find(user => user.id === where.id)
        if (existing) return existing
        users.push(create)
        return create
      },
    },
    category: {
      createMany({ data, skipDuplicates }) {
        assert.equal(skipDuplicates, true)
        for (const item of data) {
          if (!categories.some(c => c.slug === item.slug || c.name === item.name)) {
            categories.push({ ...item, id: item.slug })
          }
        }
      },
      findMany: ({ where }) => categories.filter(c => where.slug.in.includes(c.slug)),
    },
    product: {
      createMany({ data, skipDuplicates }) {
        assert.equal(skipDuplicates, true)
        const before = products.length
        for (const item of data) {
          if (!products.some(p => p.id === item.id)) products.push(item)
        }
        return { count: products.length - before }
      },
    },
  }
  return { users, products, categories, db: { $transaction: fn => fn(tx) } }
}

test('demo reruns preserve accounts, category names, sold items and existing listings', async () => {
  const { db, users, products, categories } = fixture()
  assert.equal((await seedDemo(db, 'first')).count, 10)
  const sql = require('node:fs').readFileSync(require.resolve('../prisma/migrations/20261231160000_catalog_directory/migration.sql'), 'utf8')
  const places = new Set([...sql.matchAll(/\('([^']+)','(?:campus|dorm|other)',\d+\)/g)].map(match => match[1]))
  assert.equal(places.size, 64)
  for (const product of products.slice(1)) assert.ok(places.has(product.location), product.location)
  assert.ok(products.slice(1).every(p => p.userId === users[1].id))
  assert.ok(products.some(p => p.categoryId === 'existing'))
  products[1].status = 'SOLD'
  assert.equal((await seedDemo(db, 'second')).count, 0)
  assert.equal(users.length, 2)
  assert.equal(users[1].passwordHash, 'first')
  assert.equal(categories[0].name, 'Custom title')
  assert.equal(products.length, 11)
  assert.deepEqual(products[0], { id: 'original', userId: 'owner' })
  assert.equal(products[1].status, 'SOLD')
  products.pop()
  assert.equal((await seedDemo(db, 'third')).count, 1)
})

test('conflicting seller identity prevents any listing writes', async () => {
  const { db, users, products } = fixture()
  await seedDemo(db, 'first')
  users[1].email = 'another@example.org'
  products.pop()
  await assert.rejects(seedDemo(db, 'second'), /already in use/)
  assert.equal(products.length, 10)
})
