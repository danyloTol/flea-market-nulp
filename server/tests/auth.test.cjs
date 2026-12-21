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
