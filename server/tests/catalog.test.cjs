const assert = require('node:assert/strict')
const { test, before, after } = require('node:test')
const { once } = require('node:events')
const express = require('express')

const categories = [{ id: 'cat', name: 'Books', slug: 'textbooks' }]
const locations = [{ name: 'Campus', kind: 'campus', position: 0 }]
const visible = { status: 'ACTIVE', hiddenReason: null, user: { bannedAt: null } }
const db = {
  category: { findMany: async () => categories },
  location: { findMany: async () => locations },
  product: {
    groupBy: async ({ where }) => {
      assert.deepEqual(where, visible)
      return [{ location: 'Campus' }, { location: 'Legacy' }]
    },
    findMany: async () => [],
    count: async () => 0,
  },
  user: { findUnique: async () => null },
}

let server, base
before(async () => {
  const id = require.resolve('../dist/prisma')
  require.cache[id] = { id, loaded: true, exports: db }
  const app = express()
  app.use('/categories', require('../dist/routes/categoryRoutes').default)
  app.get('/products', require('../dist/controllers/productController').getProducts)
  app.get('/users/:id', require('../dist/controllers/sellerController').getSeller)
  server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  base = 'http://127.0.0.1:' + server.address().port
})
after(() => server?.close())

test('directory preserves basic categories and isolates legacy places on visible listings', async () => {
  assert.deepEqual(await (await fetch(base + '/categories')).json(), { data: categories })
  assert.deepEqual(await (await fetch(base + '/categories?catalog=1')).json(),
    { data: categories, locations, legacy: ['Legacy'] })
})

test('condition and exact location combine with free pricing and visibility rules', async t => {
  const spy = t.mock.method(db.product, 'findMany')
  const result = await fetch(base + '/products?condition=USED&location=Hall%201&maxPrice=0')
  assert.equal(result.status, 200)
  assert.deepEqual(spy.mock.calls[0].arguments[0].where,
    { ...visible, condition: 'USED', location: 'Hall 1', price: { lte: 0 } })
  for (const query of ['condition=GOOD', 'condition=USED&condition=NEW', 'minPrice=2&maxPrice=1']) {
    assert.equal((await fetch(base + '/products?' + query)).status, 400)
  }
  assert.equal(spy.mock.callCount(), 1)
})

test('seller price sorting is stable and rejects unknown options before querying', async t => {
  const spy = t.mock.method(db.user, 'findUnique', async () => ({ id: 'alice', products: [], _count: { products: 0 } }))
  for (const sort of ['asc', 'desc']) {
    assert.equal((await fetch(base + '/users/alice?sort=' + sort)).status, 200)
    assert.deepEqual(spy.mock.calls.at(-1).arguments[0].select.products.orderBy,
      [{ price: sort }, { createdAt: 'desc' }, { id: 'desc' }])
  }
  assert.equal((await fetch(base + '/users/alice?sort=invalid')).status, 400)
  assert.equal(spy.mock.callCount(), 2)
})
