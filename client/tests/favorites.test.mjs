import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getFavoriteIds, setFavorite } from '../src/api/favorites.ts'

test('favorites collect IDs across pages and send the current bearer token', async t => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push(url)
    assert.equal(options.headers.get('Authorization'), 'Bearer alice')
    const page = calls.length
    return Response.json({ data: [{ id: String(page) }], pagination: { page, totalPages: 2 } })
  })
  assert.deepEqual([...await getFavoriteIds('alice', new AbortController().signal)], ['1', '2'])
  assert.deepEqual(calls, ['/api/favorites?page=1&limit=50', '/api/favorites?page=2&limit=50'])
})

test('favorites handle empty success responses and reject failed writes', async t => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push([url, options.method])
    return new Response(null, { status: calls.length === 3 ? 404 : 204 })
  })
  const signal = new AbortController().signal
  await setFavorite('bob', 'book', true, signal)
  await setFavorite('bob', 'book', false, signal)
  assert.deepEqual(calls, [['/api/favorites/book', 'POST'], ['/api/favorites/book', 'DELETE']])
  await assert.rejects(setFavorite('bob', 'missing', true, signal), { status: 404 })
})

test('favorites stop loading when the session changes between pages', async t => {
  const controller = new AbortController()
  const request = t.mock.method(globalThis, 'fetch', async () => {
    controller.abort()
    return Response.json({ data: [], pagination: { page: 1, totalPages: 2 } })
  })
  await assert.rejects(getFavoriteIds('alice', controller.signal), { name: 'AbortError' })
  assert.equal(request.mock.callCount(), 1)
})
