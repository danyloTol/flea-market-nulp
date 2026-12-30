import assert from 'node:assert/strict'
import { test } from 'node:test'
import { apiFetch, readJson, ApiError } from '../src/api/http.ts'
import { getCategories, uploadProductImage } from '../src/api/products.ts'
import { setUserBan } from '../src/api/moderation.ts'
import { loadApi } from './load-api.mjs'
import { recover } from '../src/api/recovery.ts'

test('recovery sends credentials in POST bodies and accepts only the expected status', async t => {
  const email = { email: 'alice@example.org' }
  const reset = { token: 'a'.repeat(64), newPassword: 'replacement' }
  const calls = []
  const statuses = [202, 204, 200, 400]
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push([url, options.method, JSON.parse(options.body)])
    return new Response(null, { status: statuses.shift() })
  })
  await recover(email)
  await recover(reset)
  assert.deepEqual(calls, [['/api/auth/forgot-password', 'POST', email], ['/api/auth/reset-password', 'POST', reset]])
  await assert.rejects(recover(email), ApiError)
  await assert.rejects(recover(reset), { status: 400 })
})

test('API calls require relative endpoint paths', t => {
  const fetch = t.mock.method(globalThis, 'fetch')
  for (const path of ['https://example.org', '//example.org', 'products']) {
    assert.throws(() => apiFetch(path), /API-relative/)
  }
  assert.equal(fetch.mock.callCount(), 0)
})

test('login and registration use the configured base and send credentials', async t => {
  const api = await loadApi('session', 'https://backend.example/api///')
  const payload = { email: 'test@example.org', password: 'example' }
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push(url)
    assert.equal(options.credentials, 'include')
    assert.equal(options.method, 'POST')
    assert.deepEqual(JSON.parse(options.body), url.endsWith('/register') ? { ...payload, name: 'Demo' } : payload)
    return Response.json({})
  })
  await api.submitCredentials('login', payload)
  await api.submitCredentials('register', { ...payload, name: 'Demo' })
  assert.deepEqual(calls, ['https://backend.example/api/auth/login', 'https://backend.example/api/auth/register'])
})

test('public categories preserve cancellation and omit credentials headers', async t => {
  const { signal } = new AbortController()
  const data = [{ id: '1', name: 'Books', slug: 'books' }]
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/categories')
    assert.equal(options.signal, signal)
    assert.equal(new Headers(options.headers).has('Authorization'), false)
    return Response.json({ data })
  })
  assert.deepEqual(await getCategories(signal), data)
})

test('uploads leave the multipart boundary to the browser', async t => {
  const file = new File(['image'], 'demo.png')
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/upload')
    assert.equal(options.headers.get('Authorization'), 'Bearer token')
    assert.equal(options.headers.has('Content-Type'), false)
    assert.equal(options.body.get('image').name, file.name)
    return Response.json({ url: 'image-url' })
  })
  assert.equal(await uploadProductImage(file, 'token'), 'image-url')
})

test('moderation keeps JSON headers and escapes the user ID', async t => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/moderation/users/a%2Fb/ban')
    assert.equal(options.headers.get('Authorization'), 'Bearer token')
    assert.equal(options.headers.get('Content-Type'), 'application/json')
    assert.deepEqual(JSON.parse(options.body), { banned: true })
    return Response.json({ user: { id: 'a/b' } })
  })
  assert.deepEqual(await setUserBan('token', 'a/b', true), { id: 'a/b' })
})

for (const status of [502, 503, 504]) {
  test('gateway error keeps HTTP ' + status + ' without exposing HTML', async () => {
    const response = new Response('<html>proxy details</html>', { status })
    await assert.rejects(readJson(response), error =>
      error instanceof ApiError && error.kind === 'http' &&
      error.status === status && !error.message.includes('proxy details'))
  })
}

test('request timeouts differ from deliberate cancellation', async t => {
  const mock = t.mock.method(globalThis, 'fetch', async () => { throw new DOMException('slow', 'TimeoutError') })
  await assert.rejects(apiFetch('/categories'), { kind: 'timeout', status: 0 })
  const abort = new DOMException('cancelled', 'AbortError')
  mock.mock.mockImplementation(async () => { throw abort })
  await assert.rejects(apiFetch('/categories'), error => error === abort)
})

test('invalid successful JSON cannot masquerade as data', async () => {
  for (const body of ['null', 'true', '<html>']) {
    await assert.rejects(readJson(new Response(body)), { kind: 'invalid-response' })
  }
})

test('client validation errors preserve the server message', async () => {
  const response = Response.json({ message: 'Invalid category' }, { status: 400 })
  await assert.rejects(readJson(response), { status: 400, kind: 'http', message: 'Invalid category' })
})
