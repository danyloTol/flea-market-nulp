const assert = require('node:assert/strict')
const { test } = require('node:test')
const { createProfileApp } = require('./helpers/profile-app.cjs')

async function fixture(t, count) {
  const app = await createProfileApp(count)
  t.after(() => app.close())
  return app
}
const authorization = (app, userId) => ({ Authorization: `Bearer ${app.token(userId)}` })

test('/mine is registered before /:id and requires a valid JWT', async (t) => {
  const app = await fixture(t)
  const paths = app.router.stack.filter((layer) => layer.route).map((layer) => layer.route.path)
  assert.ok(paths.indexOf('/mine') < paths.indexOf('/:id'))
  assert.equal((await fetch(`${app.url}/api/products/mine`)).status, 401)
  assert.equal((await fetch(`${app.url}/api/products/mine`, { headers: { Authorization: 'Bearer invalid' } })).status, 403)
  assert.equal(app.state.calls.length, 0)
})

test('own listings include ACTIVE and SOLD and cannot impersonate a query-string userId', async (t) => {
  const app = await fixture(t, 55)
  const response = await fetch(`${app.url}/api/products/mine?userId=owner-b&page=1&limit=50`, { headers: authorization(app) })
  assert.equal(response.status, 200)
  const body = await response.json()
  assert.deepEqual(body.pagination, { total: 55, page: 1, limit: 50, totalPages: 2 })
  assert.equal(body.data.length, 50)
  assert.ok(body.data.every((product) => product.userId === 'owner-a'))
  assert.deepEqual(new Set(body.data.map(({ status }) => status)), new Set(['ACTIVE', 'SOLD']))
  const query = app.state.calls[0].query
  assert.deepEqual(query.where, { userId: 'owner-a', status: { in: ['ACTIVE', 'SOLD'] } })
  assert.deepEqual(query.orderBy, [{ createdAt: 'desc' }, { id: 'desc' }])
  const pageTwo = await (await fetch(`${app.url}/api/products/mine?page=2&limit=50`, { headers: authorization(app) })).json()
  assert.equal(pageTwo.data.length, 5)
  const other = await (await fetch(`${app.url}/api/products/mine`, { headers: authorization(app, 'owner-b') })).json()
  assert.deepEqual(other.data.map(({ id }) => id), ['foreign-product'])
})

test('pagination caps the limit and safely handles invalid numbers', async (t) => {
  const app = await fixture(t)
  for (const [query, page, limit] of [['page=-3&limit=999', 1, 50], ['page=Infinity&limit=1.5', 1, 12]]) {
    const result = await (await fetch(`${app.url}/api/products/mine?${query}`, { headers: authorization(app) })).json()
    assert.equal(result.pagination.page, page)
    assert.equal(result.pagination.limit, limit)
  }
})

test('selling preserves the profile product but removes it from the public active catalog', async (t) => {
  const app = await fixture(t)
  const response = await fetch(`${app.url}/api/products/product-2/status`, {
    method: 'PATCH', headers: { ...authorization(app), 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'SOLD' }),
  })
  assert.equal(response.status, 200)
  assert.equal((await response.json()).product.status, 'SOLD')
  const own = await (await fetch(`${app.url}/api/products/mine`, { headers: authorization(app) })).json()
  assert.equal(own.data.find(({ id }) => id === 'product-2').status, 'SOLD')
  const catalog = await (await fetch(`${app.url}/api/products`)).json()
  assert.ok(!catalog.data.some(({ id }) => id === 'product-2'))
})

test('deleting removes a product from both owner and public lists', async (t) => {
  const app = await fixture(t)
  assert.equal((await fetch(`${app.url}/api/products/product-2`, { method: 'DELETE', headers: authorization(app) })).status, 200)
  for (const path of ['/api/products/mine', '/api/products']) {
    const result = await (await fetch(`${app.url}${path}`, { headers: authorization(app) })).json()
    assert.ok(!result.data.some(({ id }) => id === 'product-2'))
  }
})

test('mutations reject a foreign owner and leave that product unchanged', async (t) => {
  const app = await fixture(t)
  assert.equal((await fetch(`${app.url}/api/products/foreign-product/status`, {
    method: 'PATCH', headers: { ...authorization(app), 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'SOLD' }),
  })).status, 403)
  assert.equal((await fetch(`${app.url}/api/products/foreign-product`, { method: 'DELETE', headers: authorization(app) })).status, 403)
  assert.equal(app.state.products.find(({ id }) => id === 'foreign-product').status, 'ACTIVE')
})

test('an empty profile returns an empty data array with a zero total', async (t) => {
  const app = await fixture(t, 0)
  const result = await (await fetch(`${app.url}/api/products/mine`, { headers: authorization(app) })).json()
  assert.deepEqual(result.data, [])
  assert.equal(result.pagination.total, 0)
})

test('database errors produce HTTP 500 without leaking internal details', async (t) => {
  const app = await fixture(t)
  t.mock.method(console, 'error', () => {})
  app.state.fail = 'list'
  const response = await fetch(`${app.url}/api/products/mine`, { headers: authorization(app) })
  assert.equal(response.status, 500)
  assert.deepEqual(await response.json(), { message: 'Помилка сервера при отриманні власних оголошень' })
})
