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

test('OpenAPI matches Express operations and declares unique IDs and path parameters', () => {
  const expected = ['get /health']
  const routers = {
    auth: 'auth', users: 'user', products: 'product', categories: 'category',
    upload: 'upload', moderation: 'moderation', favorites: 'favorite',
  }
  for (const [prefix, moduleName] of Object.entries(routers)) {
    const router = require('../dist/routes/' + moduleName + 'Routes').default
    for (const { route } of router.stack) {
      if (!route) continue
      const path = route.path.replace(/:(\w+)/g, '{$1}').replace(/\/$/, '')
      for (const method of Object.keys(route.methods)) expected.push(method + ' /' + prefix + path)
    }
  }

  const actual = []
  const ids = new Set()
  for (const [path, operations] of Object.entries(openApi.paths)) {
    const names = Array.from(path.matchAll(/\{(\w+)\}/g), match => match[1])
    for (const [method, op] of Object.entries(operations)) {
      actual.push(method + ' ' + path)
      assert.ok(op.operationId && !ids.has(op.operationId), op.operationId)
      ids.add(op.operationId)
      const params = (op.parameters ?? []).filter(p => p.in === 'path')
      assert.deepEqual(params.map(p => p.name).sort(), [...names].sort(), path)
      assert.ok(params.every(p => p.required), path)
    }
  }
  assert.deepEqual(actual.sort(), expected.sort())
})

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
  assert.equal(schemas.RegisterRequest.properties.password.minLength, 8)
  for (const [action, status] of [['register', 201], ['login', 200], ['refresh', 200], ['logout', 204]]) {
    const operation = paths['/auth/' + action].post
    assert.ok(operation.responses[status].headers['Set-Cookie'])
    if (action === 'login' || action === 'register') {
      assert.equal(operation.security, undefined)
      assert.equal(operation.requestBody.required, true)
    }
  }
})

test('Catalog and owner listings expose different filters and response items', () => {
  const { paths } = openApi
  const catalog = paths['/products'].get
  const mine = paths['/products/mine'].get
  assert.equal(catalog.security, undefined)
  assert.deepEqual(mine.parameters.map(p => p.name), ['page', 'limit'])
  assert.deepEqual(catalog.parameters.map(p => p.name).sort(),
    ['categoryId', 'condition', 'limit', 'location', 'maxPrice', 'minPrice', 'order', 'page', 'search', 'sortBy'])
  for (const [op, name] of [[catalog, 'CatalogProduct'], [mine, 'OwnProduct']]) {
    const { properties } = op.responses[200].content['application/json'].schema
    assert.equal(properties.data.items.$ref, '#/components/schemas/' + name)
    assert.equal(properties.pagination.$ref, '#/components/schemas/Pagination')
    assert.equal(op.parameters.find(p => p.name === 'limit').schema.maximum, 50)
  }
})

test('Listing writes, own listings and photo uploads require bearer authentication', () => {
  const { paths, components: { schemas } } = openApi
  const upload = paths['/upload'].post
  for (const op of [paths['/products'].post, paths['/products/mine'].get,
    paths['/products/{id}'].delete, paths['/products/{id}/status'].patch, upload]) {
    assert.deepEqual(op.security, [{ bearerAuth: [] }])
    for (const code of [401, 403, 503]) assert.ok(op.responses[code])
  }
  assert.ok(paths['/products'].post.responses[201])
  assert.equal(schemas.CreateProductRequest.properties.images.maxItems, 3)
  const { schema } = upload.requestBody.content['multipart/form-data']
  assert.deepEqual(schema.required, ['image'])
  assert.equal(schema.properties.image.format, 'binary')
  for (const code of [400, 413, 415]) assert.ok(upload.responses[code])
})

test('Moderation documents role restrictions, ban flags and account response shapes', () => {
  const { paths, components: { schemas } } = openApi
  const list = paths['/moderation/users'].get
  const ban = paths['/moderation/users/{id}/ban'].patch
  const remove = paths['/moderation/users/{id}'].delete
  for (const [op, response] of [[list, 'ModerationListResponse'], [ban, 'SetUserBanResponse'], [remove, 'Message']]) {
    assert.deepEqual(op.security, [{ bearerAuth: [] }])
    assert.match(op.description, /MODERATOR/)
    assert.equal(op.responses[200].content['application/json'].schema.$ref, '#/components/schemas/' + response)
    for (const code of [401, 403, 500, 503]) assert.ok(op.responses[code])
  }
  for (const op of [ban, remove]) {
    assert.ok(op.parameters.some(p => p.in === 'path' && p.name === 'id' && p.required))
    assert.ok(op.responses[400] && op.responses[404])
  }
  assert.equal(ban.requestBody.content['application/json'].schema.$ref, '#/components/schemas/SetUserBanRequest')
  assert.deepEqual(schemas.SetUserBanRequest.required, ['banned'])
  assert.equal(schemas.SetUserBanRequest.properties.banned.type, 'boolean')
  assert.equal(schemas.ModerationListResponse.properties.users.items.$ref, '#/components/schemas/ModerationListItem')
  assert.equal(schemas.SetUserBanResponse.properties.user.$ref, '#/components/schemas/ModerationUser')
})
