import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { transformWithOxc } from 'vite'

async function loadModule(path, baseUrl = '') {
  const source = await readFile(new URL(path, import.meta.url), 'utf8')
  const { code } = await transformWithOxc(
    source.replace('import.meta.env.VITE_API_BASE_URL', JSON.stringify(baseUrl)), path,
  )
  return import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)
}

const api = await loadModule('../src/api/productDetails.ts')
const { getSellerContact } = await loadModule('../src/utils/sellerContact.ts')
const product = {
  id: '34343434-3434-4434-8434-343434343434',
  title: 'Ноутбук для навчання',
  description: 'Опис із сервера\nДругий рядок',
  price: 12500,
  location: '5-й корпус (ІКНІ)',
  images: ['https://images.example/one.jpg', 'https://images.example/two.jpg'],
  category: { id: 'category-uuid', name: 'Електроніка', slug: 'electronics' },
  user: {
    id: 'seller-uuid', name: 'Остап Політехнік', email: 'seller@example.com',
    telegram: '@ostap_lpnu', institute: 'ІКНІ', createdAt: '2026-11-20T12:00:00.000Z',
  },
  status: 'ACTIVE',
  createdAt: '2026-11-21T12:00:00.000Z',
}

test('fetches the URL ID without authentication and accepts the raw backend product', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, `/api/products/${product.id}`)
    assert.equal(options.headers, undefined)
    assert.equal(options.method, undefined)
    return Response.json(product)
  })
  assert.deepEqual(await api.getProductDetails(product.id), product)
})

test('encodes ID as one path segment and forwards the abort signal', async (t) => {
  const controller = new AbortController()
  t.mock.method(globalThis, 'fetch', async (url, { signal }) => {
    assert.equal(url, '/api/products/id%2F%3F%23%20%D1%82%D0%B5%D1%81%D1%82')
    assert.equal(signal, controller.signal)
    return Response.json(product)
  })
  await api.getProductDetails('id/?# тест', controller.signal)
})

test('supports a configured API base URL without requiring catalog changes', async (t) => {
  const remoteApi = await loadModule('../src/api/productDetails.ts', 'https://backend.example/api/')
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(url, `https://backend.example/api/products/${product.id}`)
    return Response.json(product)
  })
  await remoteApi.getProductDetails(product.id)
})

test('404 maps to not found even when the response has no JSON body', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 404 }))
  assert.equal(await api.getProductDetails('deleted-id'), null)
})

test('HTTP 500 and other non-404 failures remain errors', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 500 }))
  await assert.rejects(api.getProductDetails(product.id), /Не вдалося завантажити/)
  mock.mock.mockImplementation(async () => new Response('', { status: 400 }))
  await assert.rejects(api.getProductDetails(product.id), /Не вдалося завантажити/)
})

test('invalid JSON and network failures reject', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async () => new Response('<html>'))
  await assert.rejects(api.getProductDetails(product.id), SyntaxError)
  mock.mock.mockImplementation(async () => { throw new TypeError('Network error') })
  await assert.rejects(api.getProductDetails(product.id), /Network error/)
})

test('invalid response shapes reject before rendering the page', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch')
  for (const body of [null, {}, { data: product }, { ...product, user: null },
    { ...product, images: [42] }, { ...product, price: '12500' }]) {
    mock.mock.mockImplementation(async () => Response.json(body))
    await assert.rejects(api.getProductDetails(product.id), /Некоректна відповідь/)
  }
})

test('zero price, no photos and null optional seller fields are valid', async (t) => {
  const minimal = {
    ...product, price: 0, images: [],
    user: { ...product.user, telegram: null, institute: null },
  }
  t.mock.method(globalThis, 'fetch', async () => Response.json(minimal))
  assert.deepEqual(await api.getProductDetails(product.id), minimal)
})

test('aborting a request propagates cancellation', async (t) => {
  const controller = new AbortController()
  t.mock.method(globalThis, 'fetch', async (_url, { signal }) => {
    controller.abort()
    signal.throwIfAborted()
  })
  await assert.rejects(api.getProductDetails(product.id, controller.signal), { name: 'AbortError' })
})

test('Telegram username formats produce a canonical public profile link', () => {
  for (const telegram of ['@ostap_lpnu', 'ostap_lpnu', ' https://t.me/ostap_lpnu/ ', 'https://telegram.me/ostap_lpnu']) {
    assert.deepEqual(getSellerContact({ telegram, email: 'seller@example.com' }), {
      kind: 'telegram', href: 'https://t.me/ostap_lpnu',
    })
  }
})

test('missing or unsupported Telegram contact falls back to email', () => {
  for (const telegram of [null, '', '  ', 'javascript:alert(1)', 'https://example.com/ostap_lpnu']) {
    assert.deepEqual(getSellerContact({ telegram, email: ' seller@example.com ' }), {
      kind: 'email', href: 'mailto:seller@example.com',
    })
  }
})

test('no available contact produces no link, and email cannot inject URL parameters', () => {
  assert.equal(getSellerContact({ telegram: null, email: '' }), null)
  assert.equal(getSellerContact({ telegram: '', email: 'invalid-address' }), null)
  assert.equal(getSellerContact({ telegram: null, email: 'seller@example.com\r\nBcc:other@example.com' }), null)
  assert.equal(getSellerContact({ telegram: null, email: 'seller?subject=x@example.com' }).href,
    'mailto:seller%3Fsubject%3Dx@example.com')
})
