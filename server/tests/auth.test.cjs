const assert = require('node:assert/strict')
const { test, before, after, beforeEach } = require('node:test')
const { randomUUID, createHash } = require('node:crypto')
const express = require('express')
const jwt = require('jsonwebtoken')

// Node runs each test file in its own process. Keep real Express, bcrypt and JWT,
// replacing only persistence and configuration before loading the compiled routes.
const secret = randomUUID()
const sessions = []
let user, server, base
function add(data) {
  sessions.push({ revokedAt: null, ...data })
}
function match(where) {
  return sessions.find(row => row.revokedAt === where.revokedAt &&
    (!where.expiresAt || row.expiresAt > where.expiresAt.gt) &&
    (!where.user || user.bannedAt === where.user.bannedAt) &&
    ['id', 'userId', 'refreshTokenHash'].every(k => !(k in where) || row[k] === where[k]))
}
const db = {
  user: {
    delete({ where }) {
      assert.deepEqual(where, { id: user.id, bannedAt: null, passwordHash: user.passwordHash })
      user = null
      sessions.length = 0
      return { avatarPublicId: null }
    },
    update({ where, data, select }) {
      if (data.sessions) {
        assert.equal(where.passwordHash, user.passwordHash)
        assert.equal(where.id, user.id)
        user.passwordHash = data.passwordHash
        const edit = data.sessions.updateMany
        for (const row of sessions) {
          if (row.userId === user.id && row.revokedAt === edit.where.revokedAt) Object.assign(row, edit.data)
        }
        return { id: user.id }
      }
      assert.deepEqual(where, { id: user.id, bannedAt: null })
      Object.assign(user, data)
      return Object.fromEntries(Object.keys(select).map(key => [key, user[key]]))
    },
    findUnique: ({ where }) => user && (where.id === user.id || where.email === user.email) ? user : null,
    create({ data }) {
      const { sessions: nested, passwordHash, ...fields } = data
      const account = { ...fields, id: randomUUID(), role: 'USER', bannedAt: null }
      user = { ...account, passwordHash }
      add({ ...nested.create, userId: user.id })
      return account
    },
  },
  session: {
    create: ({ data }) => add(data),
    findFirst: ({ where }) => match(where) ? { user } : null,
    updateManyAndReturn({ where, data }) {
      const row = match(where)
      return row ? [Object.assign(row, data)] : []
    },
    updateMany(query) {
      return { count: this.updateManyAndReturn(query).length }
    },
  },
}
before(async () => {
  process.env.NODE_ENV = 'production'
  for (const [path, value] of [['../dist/prisma', db], ['../dist/config/jwt', { jwtSecret: secret }]]) {
    const id = require.resolve(path)
    require.cache[id] = { id, loaded: true, exports: value }
  }
  const app = express()
  app.use(express.json(), require('../dist/routes/authRoutes').default)
  app.use('/api/users', require('../dist/routes/userRoutes').default)
  server = app.listen(0, '127.0.0.1')
  await require('node:events').once(server, 'listening')
  base = 'http://127.0.0.1:' + server.address().port
})
beforeEach(() => { sessions.length = 0; user = null })
after(() => server && new Promise(resolve => server.close(resolve)))

const credentials = { email: 'test@example.org', name: 'Demo', password: randomUUID() }
const post = (path, cookie = '', body) => fetch(base + path, {
  method: 'POST', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
})
const me = token => fetch(base + '/me', { headers: { Authorization: 'Bearer ' + token } })
async function issue(path = '/register', cookie) {
  const response = await post(path, cookie, path === '/refresh' ? undefined : credentials)
  assert.equal(response.status, path === '/register' ? 201 : 200)
  const header = response.headers.get('set-cookie')
  for (const flag of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/api/auth']) assert.ok(header.includes(flag))
  const raw = header.split(';')[0]
  const body = await response.json()
  assert.ok(!JSON.stringify(body).includes(raw.split('=')[1]))
  assert.equal(body.user?.passwordHash, undefined)
  return { cookie: raw, token: body.token }
}

const patchProfile = (token, body) => fetch(base + '/api/users/me', {
  method: 'PATCH',
  headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
  body: JSON.stringify(body),
})

test('public seller pages select only public fields and paginate active listings', async t => {
  let query
  t.mock.method(db.user, 'findUnique', args => {
    query = args
    return args.where.id === 'alice' ? { name: 'Alice', products: [], _count: { products: 13 } } : null
  })
  const res = await fetch(base + '/api/users/alice?page=2')
  assert.equal(res.status, 200)
  assert.deepEqual((await res.json()).pagination, { total: 13, page: 2, limit: 12, totalPages: 2 })
  assert.deepEqual(query.where, { id: 'alice', bannedAt: null })
  assert.deepEqual(Object.keys(query.select).sort(), ['_count', 'avatarUrl', 'createdAt', 'id', 'institute', 'name', 'products'])
  assert.equal(query.select.products.skip, 12)
  assert.deepEqual(query.select.products.where, { status: 'ACTIVE', hiddenReason: null })
  assert.deepEqual(query.select._count.select.products.where, { status: 'ACTIVE', hiddenReason: null })
  assert.equal((await fetch(base + '/api/users/unavailable')).status, 404)
  assert.equal((await fetch(base + '/api/users/alice?page=-1')).status, 400)
})

test('profile updates normalize contacts, preserve omitted fields and clear optional values', async () => {
  const { token } = await issue()
  const response = await patchProfile(token, {
    name: '  Данило ', telegram: 'https://t.me/student_nulp/', institute: ' ІКНІ ',
  })
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), {
    id: user.id, email: credentials.email, name: 'Данило', role: 'USER',
    telegram: '@student_nulp', institute: 'ІКНІ',
  })
  const cleared = await patchProfile(token, { telegram: null, institute: ' ' })
  assert.equal(cleared.status, 200)
  assert.equal(user.name, 'Данило')
  assert.equal(user.telegram, null)
  assert.equal(user.institute, null)
})

test('profile visibility accepts only boolean values and preserves private contacts', async () => {
  const { token } = await issue()
  assert.equal((await patchProfile(token, { showEmail: 'false' })).status, 400)
  const result = await patchProfile(token, { showEmail: false, showTelegram: true })
  const profile = await result.json()
  assert.equal(profile.showEmail, false)
  assert.equal(profile.showTelegram, true)
  assert.equal(profile.email, credentials.email)
})

test('invalid and protected fields reject the entire profile update', async () => {
  const { token } = await issue()
  const initial = { ...user }
  for (const body of [
    {}, [], { name: ' ' }, { name: null }, { name: 'x'.repeat(81) },
    { institute: 'x'.repeat(121) }, { telegram: 'https://example.org/user' },
    { telegram: 42 }, { institute: {} },
    ...['role', 'email', 'id', 'userId', 'passwordHash', 'bannedAt', 'avatarUrl']
      .map(key => ({ name: 'Changed', [key]: 'other' })),
  ]) {
    assert.equal((await patchProfile(token, body)).status, 400)
    assert.deepEqual(user, initial)
  }
})

test('profile changes require an active session and an unblocked account', async () => {
  const { token } = await issue()
  const body = { name: 'Changed' }
  assert.equal((await patchProfile(null, body)).status, 401)
  user.bannedAt = new Date()
  assert.equal((await patchProfile(token, body)).status, 403)
  user.bannedAt = null
  sessions[0].revokedAt = new Date()
  assert.equal((await patchProfile(token, body)).status, 401)
  assert.equal(user.name, credentials.name)
})

test('account deletion requires the current password and cannot target another user', async () => {
  const { token, cookie } = await issue()
  const remove = body => fetch(base + '/api/users/me', {
    method: 'DELETE', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const currentPassword = credentials.password
  assert.equal((await remove({})).status, 400)
  assert.equal((await remove({ currentPassword, id: 'other' })).status, 400)
  assert.equal((await remove({ currentPassword: 'wrong' })).status, 403)
  assert.equal((await me(token)).status, 200)
  const response = await remove({ currentPassword })
  assert.equal(response.status, 204)
  assert.match(response.headers.get('set-cookie'), /^refreshToken=;/)
  assert.equal((await me(token)).status, 401)
  assert.equal((await post('/refresh', cookie)).status, 401)
  assert.equal((await post('/login', '', credentials)).status, 401)
})

test('registration enforces new password limits while legacy passwords still work at login', async () => {
  for (const password of ['1234567', ' 1234567 ', 'ї'.repeat(37), '😀'.repeat(4)]) {
    assert.equal((await post('/register', '', { ...credentials, password })).status, 400)
  }
  assert.equal((await post('/register', '', { ...credentials, password: '12345678' })).status, 201)
  user.passwordHash = await require('bcrypt').hash('legacy', 4)
  assert.equal((await post('/login', '', { ...credentials, password: 'legacy' })).status, 200)
})

test('changing password requires proof and revokes both access and refresh on all devices', async () => {
  const first = await issue()
  const second = await issue('/login')
  const change = (currentPassword, newPassword) => fetch(base + '/api/users/me/password', {
    method: 'PATCH', headers: { Authorization: 'Bearer ' + first.token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ currentPassword, newPassword }),
  })
  const next = randomUUID()
  assert.equal((await change('wrong', next)).status, 403)
  for (const weak of ['short', 'ї'.repeat(37), credentials.password]) {
    assert.equal((await change(credentials.password, weak)).status, 400)
  }
  const result = await change(credentials.password, next)
  assert.equal(result.status, 204)
  assert.match(result.headers.get('set-cookie'), /^refreshToken=;.*Path=\/api\/auth/)
  for (const device of [first, second]) {
    assert.equal((await me(device.token)).status, 401)
    assert.equal((await post('/refresh', device.cookie)).status, 401)
  }
  assert.equal((await post('/login', '', credentials)).status, 401)
  assert.equal((await post('/login', '', { ...credentials, password: next })).status, 200)
})

test('registration issues a 15-minute JWT and stores only a hash for 14 days', async () => {
  const start = Date.now()
  const { cookie, token } = await issue()
  const claims = jwt.verify(token, secret)
  assert.equal(claims.exp - claims.iat, 900)
  assert.equal(claims.sessionId, sessions[0].id)
  assert.equal(claims.userId, user.id)
  const ttl = 14 * 86400000
  assert.ok(sessions[0].expiresAt >= start + ttl && sessions[0].expiresAt <= Date.now() + ttl)
  assert.equal(sessions[0].refreshTokenHash, createHash('sha256').update(cookie.split('=')[1]).digest('hex'))
  assert.equal((await me(token)).status, 200)
})

test('duplicate signup and wrong password never create a second session', async () => {
  await issue()
  assert.equal((await post('/register', '', credentials)).status, 409)
  assert.equal((await post('/login', '', { ...credentials, password: 'incorrect' })).status, 401)
  assert.equal(sessions.length, 1)
})

test('rotation preserves deadline, rejects replay and accepts the replacement', async () => {
  const first = await issue()
  const deadline = sessions[0].expiresAt.getTime()
  const next = await issue('/refresh', first.cookie)
  assert.notEqual(next.cookie, first.cookie)
  assert.equal((await post('/refresh', first.cookie)).status, 401)
  await issue('/refresh', next.cookie)
  assert.equal(sessions[0].expiresAt.getTime(), deadline)
})

test('only one competing refresh succeeds, loser does not overwrite the cookie', async () => {
  const { cookie } = await issue()
  const pair = await Promise.all([post('/refresh', cookie), post('/refresh', cookie)])
  assert.deepEqual(pair.map(r => r.status).sort(), [200, 401])
  assert.equal(pair.find(r => r.status === 401).headers.get('set-cookie'), null)
})

test('logout revokes access and refresh only for this device and is idempotent', async () => {
  const first = await issue()
  const second = await issue('/login')
  const response = await post('/logout', first.cookie)
  assert.equal(response.status, 204)
  assert.match(response.headers.get('set-cookie'), /^refreshToken=;.*Path=\/api\/auth.*1970/)
  assert.equal((await post('/logout', first.cookie)).status, 204)
  assert.equal((await me(first.token)).status, 401)
  assert.equal((await post('/refresh', first.cookie)).status, 401)
  assert.equal((await me(second.token)).status, 200)
})

test('missing or malformed cookies cannot refresh; anonymous logout succeeds', async () => {
  for (const cookie of ['', 'refreshToken=bad']) assert.equal((await post('/refresh', cookie)).status, 401)
  assert.equal((await post('/logout')).status, 204)
})

test('banned accounts and expired sessions cannot renew or use access tokens', async () => {
  const { cookie, token } = await issue()
  user.bannedAt = new Date()
  assert.equal((await me(token)).status, 403)
  assert.equal((await post('/login', '', credentials)).status, 403)
  assert.equal((await post('/refresh', cookie)).status, 401)
  user.bannedAt = null
  sessions[0].expiresAt = new Date(0)
  assert.equal((await me(token)).status, 401)
  assert.equal((await post('/refresh', cookie)).status, 401)
})

test('legacy, mismatched and expired JWTs are rejected', async () => {
  await issue()
  const claims = { userId: user.id, sessionId: sessions[0].id }
  for (const payload of [{ userId: user.id }, { ...claims, userId: 'other' }, { ...claims, sessionId: 'other' }]) {
    assert.equal((await me(jwt.sign(payload, secret, { expiresIn: 900 }))).status, 401)
  }
  assert.equal((await me(jwt.sign(claims, secret, { expiresIn: -1 }))).status, 401)
})
