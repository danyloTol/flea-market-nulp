const assert = require('node:assert/strict')
const { once } = require('node:events')
const { test } = require('node:test')
const express = require('express')
const docs = require('../dist/docs/router').default

test('Swagger UI serves local assets and the OpenAPI health operation', async t => {
  const app = express()
  app.use('/api', docs)
  const server = app.listen(0, '127.0.0.1')
  t.after(() => new Promise(resolve => server.close(resolve)))
  await once(server, 'listening')
  const base = 'http://127.0.0.1:' + server.address().port + '/api'
  const spec = await fetch(base + '/openapi.json')
  assert.equal(spec.status, 200)
  const document = await spec.json()
  assert.equal(document.openapi, '3.0.3')
  assert.equal(document.servers[0].url, '/api')
  assert.ok(document.paths['/health'].get.responses['200'])
  const page = await fetch(base + '/docs')
  assert.equal(page.status, 200)
  assert.equal(page.url, base + '/docs/')
  assert.ok((await page.text()).includes(document.info.title))
  for (const asset of ['swagger-ui.css', 'swagger-ui-bundle.js', 'swagger-ui-standalone-preset.js', 'swagger-ui-init.js']) {
    const response = await fetch(page.url + asset)
    assert.equal(response.status, 200, asset)
    const text = await response.text()
    assert.ok(text.length > 0)
    if (asset === 'swagger-ui-init.js') assert.ok(text.includes('getHealth'))
  }
})
