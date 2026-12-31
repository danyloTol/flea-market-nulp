const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const express = require('express')
const { once } = require('node:events')
const { configureApi, apiError } = require('../dist/middleware/apiPolicy')
let server, url
before(async () => {
  process.env.APP_ORIGIN = 'https://market.example.org'
  const app = express()
  configureApi(app)
  app.post('/api/auth/login', (_, res) => res.sendStatus(204))
  app.use(apiError)
  server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  url = 'http://127.0.0.1:' + server.address().port + '/api/auth/login'
})
after(() => server.close())
const post = (body, origin = process.env.APP_ORIGIN) => fetch(url, {
  method: 'POST', headers: { origin, 'content-type': 'application/json' }, body,
})
test('approved origins receive credential headers and foreign writes are rejected', async () => {
  const response = await post('{}')
  assert.equal(response.status, 204)
  assert.equal(response.headers.get('access-control-allow-origin'), process.env.APP_ORIGIN)
  assert.equal(response.headers.get('x-powered-by'), null)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.equal((await post('{}', 'https://unrelated.example')).status, 403)
})
test('invalid and oversized JSON produce safe JSON errors', async () => {
  const bad = await post('{"private":')
  assert.equal(bad.status, 400)
  assert.ok((await bad.json()).message)
  assert.equal((await post(JSON.stringify({ x: 'a'.repeat(33000) }))).status, 413)
})
test('login requests are bounded with a retry hint', async () => {
  let response
  for (let i = 0; i < 21; i++) response = await post('{}')
  assert.equal(response.status, 429)
  assert.equal(response.headers.get('retry-after'), '900')
})
