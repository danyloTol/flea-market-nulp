const assert = require('node:assert/strict')
const { test, before, beforeEach, after } = require('node:test')
const { once } = require('node:events')
const express = require('express')
const jwt = require('jsonwebtoken')
const secret = 'avatar-test-secret'
const token = jwt.sign({ userId: 'alice', sessionId: 's' }, secret, { expiresIn: '15m' })
let user, server, url, events, failure
process.env.CLOUDINARY_CLOUD_NAME = 'test'
const db = {
  $transaction: fn => fn(db),
  mediaAsset: {
    create() {},
    update({data}) { if (data.avatarOfId) events.push('attach') },
    updateMany({where}) {
      assert.equal(where.avatarOfId, 'alice')
      events.push('detach')
    },
  },
  session: { findFirst: () => ({ user }) },
  user: {
    findUnique: () => ({ avatarPublicId: user.avatarPublicId }),
    updateMany({ where, data }) {
      events.push('update')
      assert.equal(where.id, user.id)
      if (failure === 'database') throw new Error()
      if (where.avatarPublicId !== user.avatarPublicId) return { count: 0 }
      Object.assign(user, data)
      return { count: 1 }
    },
  },
}
const uploader = {
  upload_stream(options, callback) {
    events.push('upload')
    return {
      on() {},
      end() {
        if (failure === 'upload') return callback(new Error())
        if (failure === 'race') user.avatarPublicId = 'newer'
        callback(null, { secure_url: 'https://example.org/new.jpg', public_id: options.public_id })
      },
    }
  },
  async destroy(id) {
    events.push('destroy:' + id)
    if (failure === 'cleanup') throw new Error()
    return { result: 'ok' }
  },
}
before(async () => {
  for (const [name, value] of Object.entries({
    prisma: db, 'config/jwt': { jwtSecret: secret }, 'config/cloudinary': { uploader },
  })) {
    const id = require.resolve('../dist/' + name)
    require.cache[id] = { id, loaded: true, exports: value }
  }
  const app = express()
  app.use('/api/users', require('../dist/routes/userRoutes').default)
  server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  url = 'http://127.0.0.1:' + server.address().port + '/api/users/me/avatar'
})
after(() => server && new Promise(resolve => server.close(resolve)))
beforeEach(() => {
  user = { id: 'alice', avatarPublicId: 'old', avatarUrl: 'https://example.org/old.jpg' }
  events = []
  failure = null
})
const headers = { Authorization: 'Bearer ' + token }
function put(bytes = Buffer.from('89504e470d0a1a0a', 'hex')) {
  const body = new FormData()
  body.append('image', new Blob([bytes], { type: 'image/png' }), 'photo.png')
  return fetch(url, { method: 'PUT', headers, body })
}

test('avatar validation runs after authentication and before cloud upload', async () => {
  for (const method of ['PUT', 'DELETE']) assert.equal((await fetch(url, { method })).status, 401)
  assert.equal((await fetch(url, { method: 'PUT', headers })).status, 400)
  assert.equal((await put(Buffer.from('not png'))).status, 415)
  assert.equal((await put(Buffer.alloc(5 * 1024 * 1024))).status, 413)
  assert.deepEqual(events, [])
})

test('first upload, replacement and repeated removal only clean up detached photos', async () => {
  user.avatarPublicId = null
  user.avatarUrl = null
  assert.equal((await put()).status, 200)
  assert.deepEqual(events, ['upload', 'update', 'detach', 'attach'])
  user.avatarPublicId = 'old'
  events = []
  assert.deepEqual(await (await put()).json(), { avatarUrl: 'https://example.org/new.jpg' })
  assert.deepEqual(events, ['upload', 'update', 'detach', 'attach'])
  for (let i = 0; i < 2; i++) {
    const res = await fetch(url, { method: 'DELETE', headers })
    assert.deepEqual(await res.json(), { avatarUrl: null })
  }
  assert.equal(user.avatarPublicId, null)
  assert.deepEqual(events.slice(4), ['update', 'detach', 'update', 'detach'])
})

test('failed upload or uncertain write never deletes the current asset', async () => {
  failure = 'upload'
  assert.equal((await put()).status, 502)
  failure = 'database'
  assert.equal((await put()).status, 500)
  assert.equal(user.avatarPublicId, 'old')
  assert.deepEqual(events, ['upload', 'upload', 'update'])
})

test('concurrent replacement leaves the losing upload unbound for expiry', async () => {
  failure = 'race'
  assert.equal((await put()).status, 409)
  assert.equal(user.avatarPublicId, 'newer')
  assert.deepEqual(events, ['upload', 'update'])
})

test('avatar uploads use generated public IDs', async () => {
  assert.equal((await put()).status, 200)
  assert.match(user.avatarPublicId, /^fmn_[a-f0-9-]{36}$/)
})
