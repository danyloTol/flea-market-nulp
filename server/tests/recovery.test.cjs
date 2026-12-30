const assert = require('node:assert/strict')
const { test, beforeEach, after } = require('node:test')
const { createHash } = require('node:crypto')
const bcrypt = require('bcrypt')
const originalFetch = global.fetch
let user, mail, revoked, ip
const db = {
  $transaction: fn => fn(db),
  session: { updateMany({ where, data }) {
    assert.deepEqual(where, { userId: 'alice', revokedAt: null })
    assert.ok(data.revokedAt instanceof Date)
    revoked++
  } },
  user: {
    findUnique({ where }) {
      return user.resetHash === where.resetHash && !user.bannedAt && user.resetExpiresAt > where.resetExpiresAt.gt
        ? { ...user } : null
    },
    updateMany({ where, data }) {
      if (where.email && (where.email !== user.email || user.resetExpiresAt > where.OR[1].resetExpiresAt.lte)) return { count: 0 }
      if (where.resetHash && where.resetHash !== user.resetHash) return { count: 0 }
      if (where.resetExpiresAt && user.resetExpiresAt <= where.resetExpiresAt.gt) return { count: 0 }
      if ('bannedAt' in where && user.bannedAt) return { count: 0 }
      Object.assign(user, data)
      return { count: 1 }
    },
  },
}
for (const [path, value] of [['prisma', db], ['config/jwt', { jwtSecret: 'test-secret' }]]) {
  const id = require.resolve('../dist/' + path)
  require.cache[id] = { id, loaded: true, exports: value }
}
const { forgotPassword, resetPassword } = require('../dist/controllers/recoveryController')
beforeEach(() => {
  Object.assign(process.env, { APP_ORIGIN: 'https://app.example.org', RESEND_API_KEY: 'test', RESEND_FROM: 'test@example.org' })
  ip = String(Math.random())
  user = { id: 'alice', email: ip + '@example.org', passwordHash: bcrypt.hashSync('original', 4), resetHash: null }
  mail = []
  revoked = 0
  global.fetch = async (url, options) => {
    assert.equal(url, 'https://api.resend.com/emails')
    mail.push(JSON.parse(options.body))
    return { ok: true }
  }
})
after(() => { global.fetch = originalFetch })
async function call(handler, body) {
  const res = {
    status(code) { this.code = code; return this },
    json(value) { this.body = value }, clearCookie(name) { this.cleared = name }, end() {},
  }
  await handler({ body, ip }, res)
  await new Promise(resolve => setImmediate(resolve))
  return { code: res.code, body: res.body, cleared: res.cleared }
}
async function request() {
  const response = await call(forgotPassword, { email: user.email.toUpperCase() })
  assert.equal(response.code, 202)
  return mail[0].text.match(/#token=([a-f0-9]{64})/)[1]
}
const reset = (token, newPassword = 'replacement') => call(resetPassword, { token, newPassword })

test('known, unknown and blocked accounts get identical public responses', async () => {
  const unknown = await call(forgotPassword, { email: 'unknown@example.org' })
  user.bannedAt = new Date()
  assert.deepEqual(await call(forgotPassword, { email: user.email }), unknown)
  assert.equal(mail.length, 0)
  user.bannedAt = null
  assert.deepEqual(await call(forgotPassword, { email: user.email }), unknown)
  assert.equal(mail.length, 1)
  assert.deepEqual(mail[0].to, [user.email])
  assert.ok(mail[0].text.includes('https://app.example.org/reset-password#token='))
})
test('only a digest is stored, concurrent redemption succeeds once and revokes sessions', async () => {
  const token = await request()
  assert.equal(user.resetHash, createHash('sha256').update(token).digest('hex'))
  assert.ok(Math.abs(+user.resetExpiresAt - Date.now() - 900000) < 5000)
  const results = await Promise.all([reset(token), reset(token)])
  assert.deepEqual(results.map(r => r.code).sort(), [204, 400])
  assert.equal(results.find(r => r.code === 204).cleared, 'refreshToken')
  assert.equal(user.resetHash, null)
  assert.equal(revoked, 1)
  assert.ok(await bcrypt.compare('replacement', user.passwordHash))
  assert.equal((await reset(token)).code, 400)
})
test('weak, identical, blocked and expired attempts cannot change the password', async () => {
  const token = await request()
  for (const value of ['short', 'original']) assert.equal((await reset(token, value)).code, 400)
  user.bannedAt = new Date()
  assert.equal((await reset(token)).code, 400)
  user.bannedAt = null
  user.resetExpiresAt = new Date(0)
  assert.equal((await reset(token)).code, 400)
  assert.equal(revoked, 0)
})
test('cooldown preserves first link and repeated requests are throttled', async () => {
  await request()
  await request()
  assert.equal(mail.length, 1)
  user.resetExpiresAt = new Date(0)
  await request()
  user.resetExpiresAt = new Date(0)
  await request()
  assert.equal(mail.length, 2)
})
test('delivery failure clears the token and missing configuration fails closed', async () => {
  global.fetch = async () => ({ ok: false })
  assert.equal((await call(forgotPassword, { email: user.email })).code, 202)
  assert.equal(user.resetHash, null)
  delete process.env.RESEND_API_KEY
  assert.equal((await call(forgotPassword, { email: user.email })).code, 503)
})
