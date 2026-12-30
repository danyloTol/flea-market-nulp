const assert = require('node:assert/strict')
const { test } = require('node:test')
const { createProfileApp } = require('./helpers/profile-app.cjs')

async function fixture(t, count) {
  const app = await createProfileApp(count)
  t.after(() => app.close())
  return app
}
const authorization = (app, userId) => ({ Authorization: `Bearer ${app.token(userId)}` })

test('hidden listings are unavailable publicly but owners see the reason', async t => {
  const app = await fixture(t)
  app.state.products[1].hiddenReason = 'spam'
  assert.equal((await fetch(app.url + '/api/products/product-2')).status, 404)
  const catalog = await (await fetch(app.url + '/api/products')).json()
  assert.ok(!catalog.data.some(item => item.id === 'product-2'))
  const mine = await (await fetch(app.url + '/api/products/mine', { headers: authorization(app) })).json()
  assert.equal(mine.data.find(item => item.id === 'product-2').hiddenReason, 'spam')
})

test('public listing details redact each private contact and omit visibility flags', async t => {
  const app = await fixture(t)
  for (const showEmail of [true, false]) for (const showTelegram of [true, false]) {
    app.state.privacy = { showEmail, showTelegram }
    const { user } = await (await fetch(app.url + '/api/products/product-2')).json()
    assert.equal(user.email, showEmail ? 'ostap@example.com' : null)
    assert.equal(user.telegram, showTelegram ? '@ostap_lpnu' : null)
    assert.equal(user.showEmail, undefined)
    assert.equal(user.avatarUrl, 'https://example.org/photo.jpg')
    assert.equal(user.avatarPublicId, undefined)
    assert.equal(user.showTelegram, undefined)
  }
})

test('/mine is registered before /:id and requires a valid JWT', async (t) => {
  const app = await fixture(t)
  const paths = app.router.stack.filter((layer) => layer.route).map((layer) => layer.route.path)
  assert.ok(paths.indexOf('/mine') < paths.indexOf('/:id'))
  assert.equal((await fetch(`${app.url}/api/products/mine`)).status, 401)
  assert.equal((await fetch(`${app.url}/api/products/mine`, { headers: { Authorization: 'Bearer invalid' } })).status, 401)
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

test('listing condition is nullable and distinct from sale status', async t => {
  const app = await fixture(t)
  for (const condition of ['NEW', 'USED', null]) {
    const result = await edit(app, { condition })
    assert.equal(result.status, 200)
    assert.equal((await result.json()).product.condition, condition)
  }
  assert.equal((await edit(app, { condition: 'SOLD' })).status, 400)
})

function edit(app, body, id = 'product-2', user = 'owner-a') {
  return fetch(app.url + '/api/products/' + id, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', ...(user ? authorization(app, user) : {}) },
    body: JSON.stringify(body),
  })
}

test('price-only edits preserve photos, ownership and all omitted listing fields', async t => {
  const app = await fixture(t)
  const item = app.state.products.find(p => p.id === 'product-2')
  item.images = ['https://example.org/photo.jpg']
  const expected = { ...item, price: 0 }
  const response = await edit(app, { price: '0' })
  assert.equal(response.status, 200)
  assert.deepEqual((await response.json()).product, expected)
})

test('owners can edit details, reorder photos and explicitly clear them', async t => {
  const app = await fixture(t)
  const images = ['https://example.org/b.jpg', 'https://example.org/a.jpg']
  const fields = { title: '  Textbook ', description: 'Calculus textbook for students', categoryId: 'category', location: ' Campus ', images }
  const response = await edit(app, fields)
  assert.equal(response.status, 200)
  const { product } = await response.json()
  assert.equal(product.title, 'Textbook')
  assert.equal(product.location, 'Campus')
  assert.equal(product.description, fields.description)
  assert.deepEqual(product.images, images)
  assert.deepEqual((await (await edit(app, { images: [] })).json()).product.images, [])
})

test('editing requires a session, an existing listing and its owner', async t => {
  const app = await fixture(t)
  const body = { price: 45 }
  assert.equal((await edit(app, body, 'product-2', null)).status, 401)
  assert.equal((await edit(app, body, 'missing')).status, 404)
  assert.equal((await edit(app, body, 'product-2', 'owner-b')).status, 403)
  assert.ok(!app.state.calls.some(call => call.operation === 'update'))
})

test('invalid or protected fields reject the whole edit', async t => {
  const app = await fixture(t)
  for (const body of [{}, [], { price: 10, userId: 'owner-b' }, { status: 'SOLD' },
    { title: ' abc ' }, { title: 'x'.repeat(81) }, { description: 'short' }, { location: ' ' },
    { categoryId: 'missing' }, { price: -1 }, { price: 1000001 }, { price: null },
    { images: ['file:///test'] }, { images: Array(4).fill('https://example.org/a.jpg') }]) {
    assert.equal((await edit(app, body)).status, 400, JSON.stringify(body))
  }
  assert.ok(!app.state.calls.some(call => call.operation === 'update'))
})
