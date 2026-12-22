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

const { openApi } = require('../dist/docs/openapi')

test('OpenAPI references resolve to existing local components', () => {
  function visit(value) {
    if (!value || typeof value !== 'object') return
    if (value.$ref) {
      assert.match(value.$ref, /^#\/components\//)
      const target = value.$ref.slice(2).split('/').reduce((node, key) => node?.[key], openApi)
      assert.ok(target, value.$ref)
    }
    for (const field of Object.values(value)) visit(field)
  }
  visit(openApi)
  assert.equal(openApi.paths['/health'].get.responses[200].content['application/json'].schema.$ref,
    '#/components/schemas/Health')
})

test('response models distinguish seller details and exclude internal secrets', () => {
  const { schemas } = openApi.components
  assert.equal(schemas.Seller.properties.email, undefined)
  assert.equal(schemas.SellerDetails.properties.email.format, 'email')
  assert.equal(schemas.User.properties.createdAt, undefined)
  assert.equal(schemas.Profile.properties.createdAt.format, 'date-time')
  assert.doesNotMatch(JSON.stringify(schemas), /passwordHash|refreshTokenHash/)
})

test('Swagger distinguishes bearer access from browser-managed session cookies', () => {
  const { paths, components: { securitySchemes, schemas } } = openApi
  assert.equal(securitySchemes.bearerAuth.scheme, 'bearer')
  assert.equal(securitySchemes.refreshCookie.in, 'cookie')
  assert.equal(securitySchemes.refreshCookie.name, 'refreshToken')
  assert.deepEqual(paths['/auth/me'].get.security, [{ bearerAuth: [] }])
  assert.deepEqual(paths['/auth/refresh'].post.security, [{ refreshCookie: [] }])
  const logout = paths['/auth/logout'].post
  assert.deepEqual(logout.security, [{ refreshCookie: [] }, {}])
  assert.equal(logout.responses[204].content, undefined)
  assert.equal(schemas.RegisterRequest.properties.password.minLength, 6)
  for (const [action, status] of [['register', 201], ['login', 200], ['refresh', 200], ['logout', 204]]) {
    const operation = paths['/auth/' + action].post
    assert.ok(operation.responses[status].headers['Set-Cookie'])
    if (action === 'login' || action === 'register') {
      assert.equal(operation.security, undefined)
      assert.equal(operation.requestBody.required, true)
    }
  }
})
