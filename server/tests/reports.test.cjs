const { test } = require('node:test')
const assert = require('node:assert/strict')
const express = require('express')
const jwt = require('jsonwebtoken')
const { once } = require('node:events')

process.env.JWT_SECRET = 'reports-test-only'
const db = {}
require.cache[require.resolve('../dist/prisma')] = { exports: { default: db, __esModule: true }, loaded: true }
const router = require('../dist/routes/moderationRoutes').default

async function fixture(t) {
  const actions = []
  const product = { id: 'p', userId: 'seller', hiddenReason: null }
  let report
  db.session = { findFirst: ({ where }) => ({ user: {
    id: where.userId, role: where.userId === 'mod' ? 'MODERATOR' : 'USER',
  } }) }
  db.$transaction = fn => fn(db)
  db.product = {
    findFirst: ({ where }) => where.id === product.id && where.hiddenReason === product.hiddenReason ? product : null,
    update: ({ data }) => Object.assign(product, data),
  }
  db.report = {
    create({ data }) {
      if (report) throw Object.assign(new Error(), { code: 'P2002' })
      report = { ...data, id: 'r', status: 'PENDING', product }
    },
    findUnique: () => report,
    findMany: ({ where }) => report?.status === where.status ? [report] : [],
    update: ({ data }) => Object.assign(report, data),
    updateMany: () => ({}),
  }
  db.moderationAction = {
    create: ({ data }) => actions.push(data),
    findMany: () => actions,
  }
  const app = express()
  app.use(express.json(), router)
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  const request = (userId, method, body, suffix = '') => fetch('http://127.0.0.1:' + server.address().port + '/reports' + suffix, {
    method, headers: { 'Content-Type': 'application/json', ...(userId && {
      Authorization: 'Bearer ' + jwt.sign({ userId, sessionId: 'session' }, process.env.JWT_SECRET, { expiresIn: 900 }),
    }) }, body: JSON.stringify(body),
  })
  return { product, actions, request }
}

const body = { productId: 'p', reason: 'SPAM' }
test('report submission validates reason, ownership, duplicates and moderator access', async t => {
  const { request } = await fixture(t)
  assert.equal((await request(null, 'POST', body)).status, 401)
  assert.equal((await request('seller', 'POST', body)).status, 403)
  assert.equal((await request('buyer', 'POST', { ...body, reason: 'OTHER' })).status, 400)
  assert.equal((await request('buyer', 'POST', body)).status, 201)
  assert.equal((await request('buyer', 'POST', body)).status, 409)
  assert.equal((await request('buyer', 'GET')).status, 403)
  assert.equal((await request('buyer', 'PATCH', { action: 'DISMISS' }, '/r')).status, 403)
})

test('moderator hides and restores a listing with an audit trail', async t => {
  const { request, product, actions } = await fixture(t)
  await request('buyer', 'POST', body)
  const decide = (action, reason) => request('mod', 'PATCH', { action, reason }, '/r')
  assert.equal((await decide('HIDE')).status, 400)
  assert.equal((await decide('HIDE', 'spam')).status, 204)
  assert.equal(product.hiddenReason, 'spam')
  assert.equal((await decide('DISMISS')).status, 409)
  assert.equal((await (await request('mod', 'GET', undefined, '?view=hidden')).json()).data.length, 1)
  assert.equal((await decide('RESTORE')).status, 204)
  assert.equal(product.hiddenReason, null)
  assert.deepEqual(actions.map(event => event.action), ['HIDE', 'RESTORE'])
})

test('dismissal leaves the product visible and records the decision', async t => {
  const { request, product, actions } = await fixture(t)
  await request('buyer', 'POST', body)
  assert.equal((await request('mod', 'PATCH', { action: 'DISMISS' }, '/r')).status, 204)
  assert.equal(product.hiddenReason, null)
  assert.equal(actions[0].moderatorId, 'mod')
  assert.equal(actions[0].action, 'DISMISS')
})
