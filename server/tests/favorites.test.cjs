const assert = require('node:assert/strict')
const { once } = require('node:events')
const { test } = require('node:test')
const express = require('express')
const jwt = require('jsonwebtoken')

process.env.JWT_SECRET = 'favorites-test-only'
const prisma = {}
const modulePath = require.resolve('../dist/prisma')
require.cache[modulePath] = { exports: { default: prisma, __esModule: true }, loaded: true }
const router = require('../dist/routes/favoriteRoutes').default

async function fixture(t) {
  const saved = []
  const product = { id: 'book', status: 'ACTIVE', hiddenReason: null }
  const seller = { bannedAt: null }
  const visible = where => saved.filter(row => row.userId === where.userId &&
    product.hiddenReason === where.product.hiddenReason && seller.bannedAt === where.product.user.bannedAt)
  prisma.session = {
    findFirst: async ({ where }) => where.userId === 'revoked' ? null : {
      user: { id: where.userId, bannedAt: where.userId === 'blocked' ? new Date() : null },
    },
  }
  prisma.product = {
    findFirst: async ({ where }) => product.id === where.id && product.status === where.status &&
      product.hiddenReason === where.hiddenReason && seller.bannedAt === where.user.bannedAt ? product : null,
  }
  prisma.favorite = {
    createMany: async ({ data, skipDuplicates }) => {
      for (const key of data) {
        if (skipDuplicates && saved.some(row => row.userId === key.userId && row.productId === key.productId)) continue
        saved.push(key)
      }
    },
    deleteMany: async ({ where }) => {
      for (let i = saved.length - 1; i >= 0; i--) {
        if (Object.entries(where).every(([key, value]) => saved[i][key] === value)) saved.splice(i, 1)
      }
    },
    findMany: async ({ where, skip, take }) => visible(where).slice(skip, skip + take).map(() => ({ product })),
    count: async ({ where }) => visible(where).length,
  }

  const app = express()
  app.use(express.json())
  app.use('/api/favorites', router)
  const server = app.listen(0, '127.0.0.1')
  t.after(() => new Promise(resolve => server.close(resolve)))
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port + '/api/favorites'
  function request(method, path = '', userId = 'alice', body) {
    const headers = { 'Content-Type': 'application/json' }
    if (userId) {
      headers.Authorization = 'Bearer ' + jwt.sign({ userId, sessionId: 'session-' + userId },
        process.env.JWT_SECRET, { expiresIn: '5m' })
    }
    return fetch(url + path, { method, headers, body: JSON.stringify(body) })
  }
  return { request, saved, product, seller }
}

test('favorites require an active session and an unblocked account on all routes', async t => {
  const { request, saved } = await fixture(t)
  for (const method of ['GET', 'POST', 'DELETE']) {
    for (const [id, status] of [[null, 401], ['revoked', 401], ['blocked', 403]]) {
      assert.equal((await request(method, method === 'GET' ? '' : '/book', id)).status, status)
    }
  }
  assert.equal(saved.length, 0)
})

test('saving and removing twice is idempotent and cannot change another account', async t => {
  const { request, saved } = await fixture(t)
  for (const id of ['alice', 'alice', 'bob']) {
    const response = await request('POST', '/book?userId=bob', id, { userId: 'bob' })
    assert.equal(response.status, 204)
    assert.equal(await response.text(), '')
  }
  assert.deepEqual(saved, [{ userId: 'alice', productId: 'book' }, { userId: 'bob', productId: 'book' }])
  for (let i = 0; i < 2; i++) {
    assert.equal((await request('DELETE', '/book?userId=bob', 'alice', { userId: 'bob' })).status, 204)
  }
  assert.deepEqual(await (await request('GET', '?userId=bob')).json(), {
    data: [], pagination: { page: 1, limit: 12, total: 0, totalPages: 0 },
  })
  assert.deepEqual((await (await request('GET', '', 'bob')).json()).data.map(p => p.id), ['book'])
})

test('removing one favorite preserves the other saved products', async t => {
  const { request, saved } = await fixture(t)
  saved.push({ userId: 'alice', productId: 'book' }, { userId: 'alice', productId: 'lamp' })
  assert.equal((await request('DELETE', '/book')).status, 204)
  assert.deepEqual(saved, [{ userId: 'alice', productId: 'lamp' }])
})

test('sold listings stay saved but cannot be newly added', async t => {
  const { request, product } = await fixture(t)
  assert.equal((await request('POST', '/book')).status, 204)
  product.status = 'SOLD'
  assert.equal((await request('POST', '/book', 'bob')).status, 404)
  assert.deepEqual((await (await request('GET')).json()).data, [product])
  assert.equal((await request('DELETE', '/book')).status, 204)
})

test('seller bans hide saved listings and counts without erasing favorites', async t => {
  const { request, seller } = await fixture(t)
  assert.equal((await request('POST', '/book')).status, 204)
  seller.bannedAt = new Date()
  assert.equal((await request('POST', '/book', 'bob')).status, 404)
  const hidden = await (await request('GET')).json()
  assert.deepEqual(hidden.data, [])
  assert.equal(hidden.pagination.total, 0)
  seller.bannedAt = null
  assert.equal((await (await request('GET')).json()).data.length, 1)
})

test('blank IDs and missing products do not create favorites', async t => {
  const { request, saved } = await fixture(t)
  for (const method of ['POST', 'DELETE']) assert.equal((await request(method, '/%20')).status, 400)
  assert.equal((await request('POST', '/missing')).status, 404)
  assert.equal(saved.length, 0)
})

test('favorites use stable newest-first pagination and select public seller fields', async t => {
  const { request } = await fixture(t)
  prisma.favorite.count = async () => 51
  let query
  prisma.favorite.findMany = async args => {
    query = args
    return [{ product: { id: 'last' } }]
  }
  const result = await (await request('GET', '?page=2&limit=999')).json()
  assert.deepEqual(result.pagination, { page: 2, limit: 50, total: 51, totalPages: 2 })
  assert.deepEqual(result.data, [{ id: 'last' }])
  assert.equal(query.skip, 50)
  assert.equal(query.take, 50)
  assert.deepEqual(query.orderBy, [{ createdAt: 'desc' }, { productId: 'desc' }])
  assert.deepEqual(query.select.product.include.user.select, { id: true, name: true, institute: true })
  await request('GET', '?page=-1&limit=1.5')
  assert.equal(query.skip, 0)
  assert.equal(query.take, 12)
})

test('favorites never expose database errors in HTTP responses', async t => {
  const { request } = await fixture(t)
  t.mock.method(console, 'error', () => {})
  for (const [method, operation] of [['GET', 'count'], ['POST', 'createMany'], ['DELETE', 'deleteMany']]) {
    prisma.favorite[operation] = async () => { throw new Error('private-database-details') }
    const response = await request(method, method === 'GET' ? '' : '/book')
    assert.equal(response.status, 500)
    assert.doesNotMatch((await response.json()).message, /private-database-details/)
  }
})
