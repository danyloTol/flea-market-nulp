import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { transformWithOxc } from 'vite'

const sessionSource = await readFile(new URL('../src/api/session.ts', import.meta.url), 'utf8')
const sessionModule = await transformWithOxc(sessionSource, 'session.ts')
const sessionUrl = 'data:text/javascript;base64,' + Buffer.from(sessionModule.code).toString('base64')

const source = await readFile(new URL('../src/api/profile.ts', import.meta.url), 'utf8')
async function loadApi(baseUrl = '') {
  const { code } = await transformWithOxc(source.replace('./session.ts', sessionUrl).replace('import.meta.env.VITE_API_BASE_URL', JSON.stringify(baseUrl)), 'profile.ts')
  return import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)
}
const api = await loadApi()
const profile = { id: 'owner', name: 'Студент', email: 'student@example.com', telegram: null, institute: null }
const product = { id: 'product-id', userId: profile.id, title: 'Книга', price: 100, status: 'ACTIVE', images: [], location: 'ГУК', createdAt: '2026-11-20T12:00:00Z' }

test('current profile comes from /auth/me with the supplied bearer token', async (t) => {
  const controller = new AbortController()
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/auth/me')
    assert.equal(options.headers.Authorization, 'Bearer session-token')
    assert.equal(options.signal, controller.signal)
    return Response.json(profile)
  })
  assert.deepEqual(await api.getCurrentProfile('session-token', controller.signal), profile)
})

test('missing authorization prevents the HTTP request', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch')
  await assert.rejects(api.getCurrentProfile(' '), { status: 401 })
  assert.equal(mock.mock.callCount(), 0)
})

test('supports a separate API origin', async (t) => {
  const remote = await loadApi('https://backend.example/api/')
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(url, 'https://backend.example/api/auth/me')
    return Response.json(profile)
  })
  await remote.getCurrentProfile('token')
})

test('own listings load every page and retain active and sold products', async (t) => {
  const pages = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const params = new URL(url, 'http://localhost').searchParams
    assert.equal(options.headers.Authorization, 'Bearer token')
    assert.equal(new URL(url, 'http://localhost').pathname, '/api/products/mine')
    assert.equal(params.has('userId'), false)
    const page = Number(params.get('page'))
    pages.push(page)
    return Response.json({
      data: page === 1 ? [product] : [{ ...product, id: 'sold-id', status: 'SOLD' }],
      pagination: { totalPages: 2 },
    })
  })
  const products = await api.getOwnProducts('token')
  assert.deepEqual(pages, [1, 2])
  assert.deepEqual(products.map(({ status }) => status), ['ACTIVE', 'SOLD'])
})

test('empty own listings are distinct from a failed request', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async () => Response.json({ data: [], pagination: { totalPages: 0 } }))
  assert.deepEqual(await api.getOwnProducts('token'), [])
  mock.mock.mockImplementation(async () => new Response('Server error', { status: 500 }))
  await assert.rejects(api.getOwnProducts('token'), { status: 500 })
})

test('a later page failure rejects instead of showing a partial profile', async (t) => {
  let calls = 0
  t.mock.method(globalThis, 'fetch', async () => ++calls === 1
    ? Response.json({ data: [product], pagination: { totalPages: 2 } })
    : new Response('', { status: 500 }))
  await assert.rejects(api.getOwnProducts('token'), { status: 500 })
})

test('PATCH uses the backend status enum and returns its confirmed product', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/products/product-id/status')
    assert.equal(options.method, 'PATCH')
    assert.equal(options.headers['Content-Type'], 'application/json')
    assert.equal(options.headers.Authorization, 'Bearer token')
    assert.deepEqual(JSON.parse(options.body), { status: 'SOLD' })
    return Response.json({ message: 'Оновлено', product: { ...product, status: 'SOLD' } })
  })
  assert.equal((await api.changeProductStatus('token', product.id, 'SOLD')).status, 'SOLD')
})

test('a contradictory PATCH response is rejected', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ product }))
  await assert.rejects(api.changeProductStatus('token', product.id, 'SOLD'), /Некоректна відповідь/)
})

test('DELETE encodes the ID and does not require a JSON response', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/products/id%2F%3F%23')
    assert.equal(options.method, 'DELETE')
    assert.equal(options.headers.Authorization, 'Bearer token')
    return new Response(null, { status: 204 })
  })
  await api.deleteProfileProduct('token', 'id/?#')
})

test('401, 403, 404 and server errors retain their HTTP status', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch')
  for (const status of [401, 403, 404, 500]) {
    mock.mock.mockImplementation(async () => Response.json({ message: 'Сервер відхилив запит' }, { status }))
    await assert.rejects(api.deleteProfileProduct('token', product.id), { status, message: 'Сервер відхилив запит' })
  }
})

test('bad profile or listing data reject before rendering', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async () => Response.json({}))
  await assert.rejects(api.getCurrentProfile('token'), /Некоректна відповідь/)
  mock.mock.mockImplementation(async () => Response.json({ data: [{ ...product, status: 'PENDING' }], pagination: { totalPages: 1 } }))
  await assert.rejects(api.getOwnProducts('token'), /Некоректна відповідь/)
})

test('network errors and cancellation propagate', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('Network error') })
  await assert.rejects(api.getCurrentProfile('token'), /Network error/)
  const controller = new AbortController()
  mock.mock.mockImplementation(async (_url, { signal }) => { controller.abort(); signal.throwIfAborted() })
  await assert.rejects(api.getOwnProducts('token', controller.signal), { name: 'AbortError' })
})
