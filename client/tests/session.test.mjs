import assert from 'node:assert/strict'
import { test, afterEach } from 'node:test'
import { authFetch, forgetSession, logoutSession, refreshAccess, startSession } from '../src/api/session.ts'

const jwt = id => 'header.' + Buffer.from(JSON.stringify({ sessionId: id })).toString('base64url') + '.test'
const original = jwt('one')
const replacement = original + '2'
const request = () => authFetch('/products', original, {
  method: 'POST', body: '{"title":"book"}',
})
const empty = status => new Response(null, { status })
afterEach(forgetSession)

test('startup shares a single cookie-based refresh across callers', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/auth/refresh')
    assert.equal(options.method, 'POST')
    assert.equal(options.credentials, 'include')
    return Response.json({ token: original })
  })
  assert.deepEqual(await Promise.all([refreshAccess(), refreshAccess()]), [original, original])
  assert.equal(fetch.mock.callCount(), 1)
})

test('three simultaneous 401s share a refresh and retry with the same body', async t => {
  startSession(original, () => {})
  let refreshes = 0
  let attempts = 0
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === '/api/auth/refresh') {
      refreshes++
      return Response.json({ token: replacement })
    }
    attempts++
    assert.equal(options.method, 'POST')
    assert.equal(options.body, '{"title":"book"}')
    const auth = options.headers.get('Authorization')
    if (auth === 'Bearer ' + original) return empty(401)
    assert.equal(auth, 'Bearer ' + replacement)
    return empty(201)
  })
  const results = await Promise.all([request(), request(), request()])
  assert.deepEqual(results.map(r => r.status), [201, 201, 201])
  assert.equal((await request()).status, 201)
  assert.equal(refreshes, 1)
  assert.equal(attempts, 7)
})

test('a forbidden action does not trigger token renewal', async t => {
  startSession(original, () => {})
  const fetch = t.mock.method(globalThis, 'fetch', async () => empty(403))
  assert.equal((await request()).status, 403)
  assert.equal(fetch.mock.callCount(), 1)
})

test('a second 401 ends the session without a retry loop', async t => {
  const end = t.mock.fn()
  startSession(original, end)
  const fetch = t.mock.method(globalThis, 'fetch', async url =>
    url.endsWith('/refresh') ? Response.json({ token: replacement }) : empty(401))
  assert.equal((await request()).status, 401)
  assert.equal(fetch.mock.callCount(), 3)
  assert.equal(end.mock.callCount(), 1)
})

for (const reason of ['expired', 'different session']) {
  test('never replay a mutation after refresh: ' + reason, async t => {
    const end = t.mock.fn()
    startSession(original, end)
    const fetch = t.mock.method(globalThis, 'fetch', async url =>
      url.endsWith('/refresh') && reason !== 'expired' ? Response.json({ token: jwt('two') }) : empty(401))
    assert.equal((await request()).status, 401)
    assert.equal(fetch.mock.callCount(), 2)
    assert.equal(end.mock.callCount(), 1)
  })
}

test('a temporary refresh failure allows another attempt', async t => {
  const end = t.mock.fn()
  startSession(original, end)
  let failed = false
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.endsWith('/refresh')) {
      if (failed) return Response.json({ token: replacement })
      failed = true
      throw new TypeError('offline')
    }
    return empty(options.headers.get('Authorization') === 'Bearer ' + replacement ? 201 : 401)
  })
  await assert.rejects(request(), error => error.kind === 'network' && error.cause?.message === 'offline')
  assert.equal((await request()).status, 201)
  assert.equal(end.mock.callCount(), 0)
})

test('logout preserves state on failure and shares a successful retry', async t => {
  const end = t.mock.fn()
  startSession(original, end)
  let status = 503
  const fetch = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/auth/logout')
    assert.equal(options.method, 'POST')
    assert.equal(options.credentials, 'include')
    return empty(status)
  })
  await assert.rejects(logoutSession())
  assert.equal(end.mock.callCount(), 0)
  status = 204
  await Promise.all([logoutSession(), logoutSession()])
  assert.equal(fetch.mock.callCount(), 2)
  assert.equal(end.mock.callCount(), 1)
})
