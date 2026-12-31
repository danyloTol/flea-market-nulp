import assert from 'node:assert/strict'

const base = new URL(process.argv[2])
if (base.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(base.hostname)) {
  throw new Error('Use HTTPS or local development')
}
async function read(path) {
  const response = await fetch(new URL(path, base), { signal: AbortSignal.timeout(90000) })
  assert.equal(response.status, 200, path)
  return response
}
for (const path of ['/', '/catalog', '/reset-password']) {
  const html = await (await read(path)).text()
  assert.match(html, /<title>FleaMarket NULP/)
  assert.match(html, /id="root"/)
}
const health = await read('/api/health')
assert.equal((await health.json()).status, 'ok')
assert.equal(health.headers.get('x-powered-by')?.toLowerCase() === 'express', false)
const guest = await fetch(new URL('/api/auth/refresh', base), {
  method: 'POST', headers: { Origin: base.origin }, redirect: 'error', signal: AbortSignal.timeout(15000),
})
assert.equal(guest.status, 401, 'Guest refresh must reach the API. Check APP_ORIGIN and the proxy.')
assert.match(guest.headers.get('content-type') ?? '', /application\/json/)
const spec = await (await read('/api/openapi.json')).json()
for (const path of ['/auth/reset-password', '/moderation/reports', '/favorites']) {
  assert.ok(spec.paths?.[path], 'Missing API route ' + path)
}
const directory = await (await read('/api/categories?catalog=1')).json()
assert.ok(Array.isArray(directory.data) && directory.data.length >= 14, 'Check category seed')
assert.ok(Array.isArray(directory.locations) && directory.locations.length >= 64, 'Check catalog directory migration')
assert.ok(Array.isArray(directory.legacy), 'Expected legacy location list')
const catalog = await (await read('/api/products?limit=1')).json()
assert.ok(Array.isArray(catalog.data) && Number.isInteger(catalog.pagination?.totalPages))
console.log('SPA routes, API health, guest refresh, OpenAPI, directory and catalog passed for', base.origin)
