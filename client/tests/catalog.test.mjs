import assert from 'node:assert/strict'
import { test } from 'node:test'
import { loadApi } from './load-api.mjs'
import * as api from '../src/api/products.ts'
const category = { id: 'category-uuid', name: 'Навчальні матеріали', slug: 'textbooks' }
const product = { category, location: '5-й корпус (ІКНІ)' }

test('query uses API names, encodes Ukrainian text and keeps zero price bounds', () => {
  const params = new URLSearchParams(api.createProductsQuery({
    search: 'вища математика',
    categoryId: category.id,
    location: product.location,
    minPrice: '0',
    maxPrice: '0',
    page: 2,
    limit: 12,
  }))
  assert.deepEqual(Object.fromEntries(params), {
    search: 'вища математика', categoryId: category.id, location: product.location,
    minPrice: '0', maxPrice: '0', page: '2', limit: '12',
  })
  assert.equal(api.createProductsQuery({ search: '', categoryId: undefined, page: 1, limit: 12 }), 'page=1&limit=12')
})

test('GET products preserves the response envelope and forwards cancellation', async (t) => {
  const payload = { data: [], pagination: { total: 0, page: 1, limit: 12, totalPages: 0 } }
  const controller = new AbortController()
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/products?page=1&limit=12')
    assert.equal(options.signal, controller.signal)
    return Response.json(payload)
  })
  assert.deepEqual(await api.getProducts('page=1&limit=12', controller.signal), payload)
})

test('a deployment can point to a separate API base URL', async (t) => {
  const remoteApi = await loadApi('products', 'https://backend.example/api/')
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(url, 'https://backend.example/api/products?page=1')
    return Response.json({ data: [], pagination: { totalPages: 0 } })
  })
  await remoteApi.getProducts('page=1')
})

test('HTTP 500 rejects instead of appearing as an empty catalog', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('Server error', { status: 500 }))
  await assert.rejects(api.getProducts('page=1'), /Не вдалося завантажити/)
})

test('invalid JSON and network failures reject', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => new Response('<html>'))
  await assert.rejects(api.getProducts('page=1'), { name: 'ApiError', kind: 'invalid-response' })
  fetchMock.mock.mockImplementation(async () => { throw new TypeError('Network error') })
  await assert.rejects(api.getProducts('page=1'), { name: 'ApiError', kind: 'network', status: 0 })
})

test('filter options include later pages, real UUIDs and unmodified locations', async (t) => {
  const pages = []
  const otherCategory = { id: 'clothing-uuid', name: 'Одяг та аксесуари', slug: 'clothing' }
  t.mock.method(globalThis, 'fetch', async (url) => {
    const params = new URL(url, 'http://localhost').searchParams
    assert.equal(params.get('limit'), '50')
    assert.deepEqual([...params.keys()].sort(), ['limit', 'page'])
    const page = Number(params.get('page'))
    pages.push(page)
    return Response.json({
      data: page === 1
        ? [product, product]
        : [{ category: otherCategory, location: 'Гуртожиток №10 (Лукаша)' }],
      pagination: { totalPages: 2 },
    })
  })
  const options = await api.getCatalogOptions()
  assert.deepEqual(pages, [1, 2])
  assert.deepEqual(options.categories, [
    { id: 'all', label: 'Усі категорії' },
    { id: category.id, label: category.name },
    { id: otherCategory.id, label: otherCategory.name },
  ])
  assert.deepEqual(options.locations.map(({ id }) => id), [
    'all', product.location, 'Гуртожиток №10 (Лукаша)',
  ])
})

test('an empty catalog still offers the all categories and locations options', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({
    data: [], pagination: { totalPages: 0 },
  }))
  const options = await api.getCatalogOptions()
  assert.equal(options.categories.length, 1)
  assert.equal(options.locations.length, 1)
  assert.equal(options.categories[0].id, 'all')
})

test('a later metadata page failure rejects rather than supplying incomplete filters', async (t) => {
  let requests = 0
  t.mock.method(globalThis, 'fetch', async () => {
    requests += 1
    return requests === 1
      ? Response.json({ data: [product], pagination: { totalPages: 2 } })
      : new Response('', { status: 500 })
  })
  await assert.rejects(api.getCatalogOptions())
  assert.equal(requests, 2)
})

test('canceling metadata loading stops before requesting more pages', async (t) => {
  const controller = new AbortController()
  let requests = 0
  t.mock.method(globalThis, 'fetch', async (_url, { signal }) => {
    requests += 1
    assert.equal(signal, controller.signal)
    controller.abort()
    signal.throwIfAborted()
  })
  await assert.rejects(api.getCatalogOptions(controller.signal), { name: 'AbortError' })
  assert.equal(requests, 1)
})

test('editing sends only changed listing fields and skips unchanged submissions', async t => {
  const initial = { title: 'Book', description: 'A used book in good condition', categoryId: 'books',
    price: 10, location: 'Campus', images: ['first', 'second'] }
  const request = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/products/book')
    assert.equal(options.method, 'PATCH')
    assert.equal(options.headers.get('Authorization'), 'Bearer test')
    return Response.json({ product: { id: 'book' } })
  })
  await api.editProduct('book', initial, { ...initial, images: [...initial.images] }, 'test')
  assert.equal(request.mock.callCount(), 0)
  await api.editProduct('book', initial, { ...initial, price: 0, images: ['second', 'first'] }, 'test')
  assert.deepEqual(JSON.parse(request.mock.calls[0].arguments[1].body), { price: 0, images: ['second', 'first'] })
})

test('editing rejects forbidden writes and unexpected product IDs', async t => {
  const initial = { title: 'Original title', images: [] }
  const edit = () => api.editProduct('book', initial, { ...initial, title: 'Edited title' }, 'test')
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json({}, { status: 403 }))
  await assert.rejects(edit(), { status: 403 })
  request.mock.mockImplementation(async () => Response.json({ product: { id: 'other' } }))
  await assert.rejects(edit(), { kind: 'invalid-response' })
})
