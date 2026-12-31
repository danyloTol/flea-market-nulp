import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { access, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { test } from 'node:test'
import { preview } from 'vite'

// Run after npm run build. Uses Chrome/Edge and Node's native CDP WebSocket,
// with deterministic API responses; no database changes or browser dependency.
const candidates = [process.env.CHROME_BIN,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium',
].filter(Boolean)
let executable
for (const candidate of candidates) {
  try { await access(candidate); executable = candidate; break } catch { /* Try next browser. */ }
}
assert(executable, 'Install Chrome/Edge or set CHROME_BIN to run browser tests')
const profile = await mkdtemp(join(tmpdir(), 'fmn57-browser-'))
const server = await preview({ preview: { host: '127.0.0.1', port: 0, strictPort: false } })
const base = 'http://127.0.0.1:' + server.httpServer.address().port
const browser = spawn(executable, ['--headless=new', '--disable-gpu', '--no-first-run',
  '--no-default-browser-check', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'],
{ windowsHide: true, stdio: 'ignore' })
let socket
const pending = new Map()
let sequence = 0
let mode = 'normal'
let browserRole = 'USER'
let reportView = ''
const exceptions = []
const requests = []
const categories = [
  { id: 'books-uuid', name: 'Книги та конспекти', slug: 'books' },
  { id: 'electronics-uuid', name: 'Техніка та ґаджети', slug: 'electronics' },
  { id: 'sport-uuid', name: 'Спорт', slug: 'sport' },
]
const products = Array.from({ length: 61 }, (_, index) => ({
  id: `listing-${index + 1}`, title: `Оголошення ${index + 1}`, description: `Опис ${index + 1}`,
  condition: index % 2 ? 'NEW' : 'USED',
  price: index % 5 === 0 ? 0 : (index + 1) * 10, images: [],
  category: categories[index === 60 ? 2 : index % 2],
  location: index === 60 ? 'Гуртожиток №11' : index % 3 === 0 ? 'Головний корпус' : '5-й корпус',
  createdAt: '2026-12-01T12:00:00.000Z', userId: 'student-id', status: 'ACTIVE',
}))

function send(method, params = {}) {
  return new Promise((resolveResult, reject) => {
    const id = ++sequence
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)) }, 15000)
    pending.set(id, { resolve: resolveResult, reject, timer })
    socket.send(JSON.stringify({ id, method, params }))
  })
}
async function evaluate(expression) {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description)
  return result.result.value
}
async function until(check) {
  const deadline = Date.now() + 15000
  while (Date.now() < deadline) {
    if (await check()) return
    await delay(50)
  }
  throw new Error('Timed out waiting for browser state')
}
const waitFor = (expression) => until(() => evaluate(`Boolean(${expression})`)).catch(async error => {
  const state = await evaluate('[location.pathname, document.readyState, document.body?.innerText.slice(0, 160)]')
  throw new Error(JSON.stringify({ expression, state, exceptions: exceptions.slice(-1) }), { cause: error })
})
const loaded = () => waitFor('document.querySelector("section[aria-busy=false]") && !document.querySelector("[role=alert]")')
async function navigate(path = '/catalog') {
  const token = String(++sequence)
  await evaluate(`window.testNavigationId = ${JSON.stringify(token)}`)
  await send('Page.navigate', { url: base + path })
  await waitFor(`window.testNavigationId !== ${JSON.stringify(token)} && document.readyState === 'complete'`)
  await waitFor('!document.querySelector("#root > p[role=status]")')
  if (path.startsWith('/catalog')) await loaded()
}
async function input(selector, value) {
  await evaluate(`document.querySelector(${JSON.stringify(selector)}).focus(); document.querySelector(${JSON.stringify(selector)}).select()`)
  await send('Input.insertText', { text: value })
  await evaluate('new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))')
}
const click = (label) => evaluate(`[...document.querySelectorAll('button')].find(e => e.textContent.trim() === ${JSON.stringify(label)}).click()`)
const count = () => evaluate('document.querySelectorAll("article").length')
const params = async () => new URLSearchParams(await evaluate('location.search'))

let authenticated = false
let account = 'student-id'
let listingPatch
let profileChanges = {}
let accountAction
let uploads = 0
let rejectEdit = false
const photoUrls = [base + '/first.jpg', base + '/second.jpg']
const avatar = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=='
const saved = new Set()
async function respond(event) {
  const url = new URL(event.request.url)
  const query = url.searchParams
  const fulfill = (body, status = 200) => send('Fetch.fulfillRequest', {
    requestId: event.requestId, responseCode: status,
    responseHeaders: [{ name: 'Content-Type', value: 'application/json' }],
    body: status === 204 ? '' : Buffer.from(JSON.stringify(body)).toString('base64'),
  })
  if (url.pathname.endsWith('/auth/refresh')) {
    assert.equal(event.request.method, 'POST')
    return authenticated ? fulfill({ token: 'browser-test-token-' + account }) : fulfill({}, 401)
  }
  if (url.pathname.startsWith('/api/moderation/reports')) {
    if (event.request.method === 'POST') {
      assert.equal(JSON.parse(event.request.postData).reason, 'SPAM')
      reportView = 'pending'
      return fulfill({}, 201)
    }
    if (event.request.method === 'PATCH') {
      reportView = JSON.parse(event.request.postData).action === 'HIDE' ? 'hidden' : ''
      return fulfill(null, 204)
    }
    return fulfill({ data: query.get('view') === reportView ? [{
      id: 'case', product: products[0], reason: 'SPAM', createdAt: products[0].createdAt,
    }] : [], hasMore: false })
  }
  if (url.pathname.startsWith('/api/favorites')) {
    assert.equal(event.request.headers.Authorization ?? event.request.headers.authorization, 'Bearer browser-test-token-' + account)
    if (url.pathname === '/api/favorites') {
      const page = Number(query.get('page'))
      const limit = Number(query.get('limit'))
      const items = products.filter(item => saved.has(account + ':' + item.id))
      const data = items.slice((page - 1) * limit, page * limit)
        .map(item => item.id === 'listing-13' ? { ...item, status: 'SOLD' } : item)
      return fulfill({ data, pagination: { page, limit, total: items.length, totalPages: Math.ceil(items.length / limit) } })
    }
    const key = account + ':' + url.pathname.split('/').at(-1)
    if (event.request.method === 'POST') saved.add(key)
    else if (event.request.method === 'DELETE') saved.delete(key)
    else assert.fail('Unexpected favorite method')
    return fulfill(null, 204)
  }
  if (event.request.method === 'POST' && url.pathname === '/api/upload') {
    uploads++
    return fulfill({ url: base + '/new.png' })
  }
  if (event.request.method === 'PATCH' && url.pathname === '/api/products/listing-2') {
    listingPatch = JSON.parse(event.request.postData)
    if (rejectEdit) return fulfill({ message: 'Test save failure' }, 500)
    return fulfill({ product: { ...products[1], ...listingPatch } })
  }
  if (url.pathname.startsWith('/api/users/') && event.request.method === 'GET') {
    if (!url.pathname.endsWith('/student-id')) return fulfill({}, 404)
    const page = Number(query.get('page'))
    return fulfill({ profile: { id: 'student-id', name: 'Seller', createdAt: products[0].createdAt },
      data: products.slice((page - 1) * 12, Math.min(page * 12, 13)),
      pagination: { page, limit: 12, totalPages: 2, total: 13 } })
  }
  if (url.pathname.startsWith('/api/users/me')) {
    assert.equal(event.request.headers.Authorization ?? event.request.headers.authorization, 'Bearer browser-test-token-' + account)
    const action = event.request.method + ' ' + url.pathname
    if (action === 'PUT /api/users/me/avatar' || action === 'DELETE /api/users/me/avatar') {
      profileChanges.avatarUrl = event.request.method === 'PUT' ? avatar : null
      return fulfill({ avatarUrl: profileChanges.avatarUrl })
    }
    const body = JSON.parse(event.request.postData)
    if (action === 'PATCH /api/users/me') {
      Object.assign(profileChanges, body)
      return fulfill({ id: account, email: 'a@example.org', telegram: null, institute: null, ...profileChanges })
    }
    accountAction = { action, body }
    authenticated = false
    return fulfill(null, 204)
  }
  assert.equal(event.request.method, 'GET', 'Unexpected request method')
  const student = { id: 'student-id', name: 'Тестовий студент', email: 'student@example.org',
    telegram: null, institute: 'ІКНІ', role: browserRole }
  if (url.pathname.endsWith('/auth/me')) return fulfill({ ...student, id: account, ...profileChanges })
  if (url.pathname.endsWith('/categories') && mode === 'options-error') return fulfill({}, 500)
  if (url.pathname.endsWith('/categories')) return fulfill({ data: categories, locations: [{ name: 'Головний корпус', kind: 'campus' }], legacy: ['Гуртожиток №11'] })
  if (url.pathname.endsWith('/moderation/users')) return fulfill({ users: [{ ...student,
    bannedAt: null, createdAt: '2026-12-01T12:00:00.000Z', _count: { products: 0 } }] })
  if (/\/products\/[^/]+$/.test(url.pathname) && !url.pathname.endsWith('/mine')) {
    const product = products.find((item) => item.id === url.pathname.split('/').at(-1))
    return product ? fulfill({ ...product, categoryId: product.category.id,
      images: product.id === 'listing-2' ? photoUrls : product.images,
      description: 'A test listing with a full description', user: { ...student,
        avatarUrl: product.id === 'listing-1' ? avatar : null } }) : fulfill({ message: 'Not found' }, 404)
  }
  requests.push(Object.fromEntries(query))
  if (mode === 'offline') return send('Fetch.failRequest', { requestId: event.requestId, errorReason: 'InternetDisconnected' })
  const fail = mode === 'error'
  if (query.get('search') === 'повільний') await delay(400)
  const filtered = products.filter((p) =>
    (!query.has('search') || `${p.title} ${p.description}`.toLowerCase().includes(query.get('search').toLowerCase())) &&
    (!query.has('categoryId') || p.category.id === query.get('categoryId')) &&
    (!query.has('location') || p.location === query.get('location')) &&
    (!query.has('condition') || p.condition === query.get('condition')) &&
    (!query.has('minPrice') || p.price >= Number(query.get('minPrice'))) &&
    (!query.has('maxPrice') || p.price <= Number(query.get('maxPrice'))))
  if (query.get('sortBy') === 'price') filtered.sort((a, b) =>
    (a.price - b.price) * (query.get('order') === 'asc' ? 1 : -1))
  const page = Number(query.get('page') || 1)
  const limit = Number(query.get('limit') || 12)
  const payload = { data: filtered.slice((page - 1) * limit, page * limit),
    pagination: { total: filtered.length, page, limit, totalPages: Math.ceil(filtered.length / limit) } }
  await send('Fetch.fulfillRequest', { requestId: event.requestId, responseCode: fail ? 500 : 200,
    responseHeaders: [{ name: 'Content-Type', value: 'application/json' }],
    body: Buffer.from(JSON.stringify(fail ? { message: 'Test error' } : payload)).toString('base64') })
}

try {
  let debuggingPort
  await until(async () => {
    try { debuggingPort = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; return true } catch { return false }
  })
  const targets = await (await fetch(`http://127.0.0.1:${debuggingPort}/json/list`)).json()
  socket = new WebSocket(targets.find((target) => target.type === 'page').webSocketDebuggerUrl)
  await once(socket, 'open')
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data)
    if (message.id) {
      const call = pending.get(message.id)
      if (!call) return
      clearTimeout(call.timer)
      pending.delete(message.id)
      if (message.error) call.reject(new Error(message.error.message))
      else call.resolve(message.result)
    } else if (message.method === 'Runtime.exceptionThrown') exceptions.push(message.params.exceptionDetails)
    else if (message.method === 'Fetch.requestPaused') respond(message.params).catch((error) => {
      // An aborted fetch no longer has an interception ID when its delayed response finishes.
      if (!error.message.includes('Invalid InterceptionId')) exceptions.push(error.message)
    })
  }
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false })
  await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/*', requestStage: 'Request' }] })

  await test('direct production /catalog load and refresh preserve search, filters and page', async () => {
    assert.equal((await fetch(base + '/catalog')).status, 200)
    await navigate('/catalog?q=Оголошення&categoryId=electronics-uuid&page=2')
    assert.equal(await evaluate('document.querySelector("h1").textContent.trim()'), 'Каталог оголошень')
    assert.equal(await count(), 12)
    assert.equal(await evaluate('document.querySelector("input[name=q]").value'), 'Оголошення')
    assert(await evaluate('document.querySelector("input[value=electronics-uuid]").checked'))
    await send('Page.reload')
    await delay(100)
    await loaded()
    assert.equal((await params()).get('page'), '2')
    assert.equal(await count(), 12)
  })
  await test('Navbar catalog navigation keeps home distinct and uses client routing', async () => {
    await navigate('/')
    assert.equal(await evaluate('document.querySelector("h1").textContent.trim()'), 'Те, що треба.Від тих, хто поруч.')
    await evaluate(`window.routingMarker = true; document.querySelector('a[href="/catalog"]').click()`)
    await loaded()
    assert.equal(await evaluate('window.routingMarker'), true)
    assert.equal(await evaluate('document.querySelector("h1").textContent.trim()'), 'Каталог оголошень')
    assert.equal(await evaluate('document.querySelectorAll("aside input[type=radio]").length'), 4)
    assert(await evaluate('[...document.querySelector("#location-select").options].some(o => o.value === "Гуртожиток №11")'))
  })
  await test('pagination uses server totals, boundaries and browser history', async () => {
    await navigate()
    await click('Наступна'); await loaded()
    assert.equal((await params()).get('page'), '2')
    assert.equal(await evaluate('document.querySelector("article h2").textContent.trim()'), 'Оголошення 13')
    await evaluate('history.back()'); await loaded()
    assert.equal((await params()).get('page'), null)
    await navigate('/catalog?page=6')
    assert.equal(await count(), 1)
    assert(await evaluate('[...document.querySelectorAll("button")].find(b => b.textContent.trim() === "Наступна").disabled'))
    await navigate('/catalog?page=99')
    assert.equal((await params()).get('page'), '6')
    for (const page of ['-1', 'abc', '1.5', 'Infinity']) {
      await navigate(`/catalog?page=${page}`)
      assert.equal(await count(), 12)
    }
  })
  await test('Navbar search preserves filters and resets pagination', async () => {
    await navigate('/catalog?categoryId=electronics-uuid&page=2')
    await input('input[name=q]', 'Оголошення')
    await evaluate('document.querySelector("form[role=search]").requestSubmit()'); await loaded()
    assert.equal((await params()).get('q'), 'Оголошення')
    assert.equal((await params()).get('categoryId'), 'electronics-uuid')
    assert.equal((await params()).get('page'), null)
  })
  await test('home page retains its API filters when Navbar search opens catalog', async () => {
    await navigate('/?categoryId=books-uuid&page=2')
    await input('input[name=q]', 'Оголошення')
    await evaluate('document.querySelector("form[role=search]").requestSubmit()'); await loaded()
    assert.equal(await evaluate('location.pathname'), '/catalog')
    assert.equal((await params()).get('categoryId'), 'books-uuid')
    assert.equal((await params()).get('page'), null)
    assert.equal(await evaluate('document.querySelector("h1").textContent.trim()'), 'Каталог оголошень')
  })
  await test('category, location, prices, free-only and reset work together', async () => {
    await navigate('/catalog?q=Оголошення')
    await waitFor('document.querySelector("input[value=books-uuid]")')
    await evaluate('document.querySelector("input[value=books-uuid]").click()'); await loaded()
    await evaluate('const select = document.querySelector("#location-select"); select.value = "Головний корпус"; select.dispatchEvent(new Event("change", { bubbles: true }))'); await loaded()
    await input('#price-from', '100'); await input('#price-to', '400'); await loaded()
    assert.equal(await count(), 4)
    await evaluate('document.querySelector("input[type=checkbox]").click()'); await loaded()
    assert.equal(await count(), 2)
    assert(await evaluate('document.querySelector("#price-from").disabled && document.querySelector("#price-to").disabled'))
    assert(requests.some((q) => q.minPrice === '0' && q.maxPrice === '0'))
    await click('Скинути фільтри'); await loaded()
    assert.equal((await params()).get('q'), 'Оголошення')
    assert.equal((await params()).get('categoryId'), null)
    assert.equal(await count(), 12)
  })
  await test('empty results and late responses never show stale products', async () => {
    await navigate()
    await input('input[name=q]', 'повільний')
    await evaluate('document.querySelector("form[role=search]").requestSubmit()')
    await until(() => requests.some((query) => query.search === 'повільний'))
    await input('input[name=q]', 'Оголошення 61')
    await evaluate('document.querySelector("form[role=search]").requestSubmit()'); await loaded()
    await delay(600)
    assert.equal(await count(), 1, JSON.stringify({ params: Object.fromEntries(await params()), requests: requests.slice(-5) }))
    await navigate('/catalog?q=does-not-exist')
    assert.equal(await count(), 0)
    assert(await evaluate('document.body.textContent.includes("Нічого не знайдено")'))
  })
  await test('HTTP, network and metadata errors recover using retry', async () => {
    for (const failure of ['error', 'offline']) {
      mode = failure
      await send('Page.navigate', { url: base + '/catalog' })
      await waitFor('document.querySelector("[role=alert]")')
      assert.equal(await count(), 0)
      mode = 'normal'
      await click('Спробувати ще раз'); await loaded()
      assert.equal(await count(), 12)
    }
  })
  await test('metadata retry restores filters while listings stay visible', async () => {
    mode = 'options-error'
    try {
      await navigate()
      await waitFor('document.querySelector("[role=status] button")')
      assert.equal(await count(), 12)
      mode = 'normal'
      await click('Повторити')
      await waitFor('document.querySelector("input[value=books-uuid]") && !document.querySelector("[role=status] button")')
    } finally {
      mode = 'normal'
    }
  })
  await test('favorites require login, persist across reloads and stay private to each account', async () => {
    const heart = 'document.querySelector("article button")'
    const check = value => waitFor(heart + '?.disabled === false && ' + heart + '.getAttribute("aria-pressed") === "' + value + '"')
    const original = await evaluate('location.pathname + location.search')
    await evaluate('document.querySelector("article button").click()')
    await waitFor('location.pathname === "/login"')
    assert.equal((await params()).get('next'), original)
    authenticated = true
    await navigate()
    await check(false)
    await evaluate(heart + '.click()')
    await check(true)
    await navigate()
    await check(true)
    account = 'other'
    await navigate()
    await check(false)
    account = 'student-id'
    await navigate()
    await check(true)
    await evaluate(heart + '.click()')
    await check(false)
    assert.equal(saved.size, 0)
    authenticated = false
    await navigate()
    assert.equal(await evaluate('location.pathname'), '/catalog')
    assert(await evaluate('document.querySelector("article").textContent.includes("Фото відсутнє")'))
    assert.equal(await evaluate('document.querySelector("article a").getAttribute("href")'), '/product/listing-1')
  })
  await test('favorites page protects guest access and handles sold items and shrinking pages', async () => {
    await navigate('/favorites?page=2')
    await waitFor('location.pathname === "/login"')
    assert.equal((await params()).get('next'), '/favorites?page=2')
    authenticated = true
    await navigate()
    await evaluate(`document.querySelector('a[href="/favorites"]').click()`)
    await waitFor('document.querySelector("main a[href=\'/catalog\']")')
    for (const item of products.slice(0, 13)) saved.add(account + ':' + item.id)
    await navigate('/favorites')
    await waitFor('document.querySelectorAll("article").length === 12')
    await click('Наступна')
    await waitFor('document.querySelector("article")?.textContent.includes("Продано")')
    await evaluate('document.querySelector("article button").click()')
    await waitFor('location.search === "" && document.querySelectorAll("article").length === 12')
    assert.equal(saved.size, 12)
    saved.clear()
    authenticated = false
    await navigate()
  })
  await test('catalog preserves dark mode and its saved preference', async () => {
    const lightBackground = await evaluate('getComputedStyle(document.querySelector("article")).backgroundColor')
    await evaluate('[...document.querySelectorAll("button")].find(button => button.getAttribute("aria-label") === "Увімкнути темну тему" && button.checkVisibility()).click()')
    await waitFor('document.documentElement.classList.contains("dark")')
    assert.notEqual(await evaluate('getComputedStyle(document.querySelector("article")).backgroundColor'), lightBackground)
    await navigate()
    assert(await evaluate('document.documentElement.classList.contains("dark")'))
    await evaluate('[...document.querySelectorAll("button")].find(button => button.getAttribute("aria-label") === "Увімкнути світлу тему" && button.checkVisibility()).click()')
    await waitFor('!document.documentElement.classList.contains("dark")')
  })
  await test('condition chip clears the filter and preserves the search', async () => {
    await navigate('/catalog?condition=NEW&q=Оголошення')
    assert.equal(requests.at(-1).condition, 'NEW')
    await click('Новий ×')
    await loaded()
    assert.equal((await params()).get('condition'), null)
    assert.equal((await params()).get('q'), 'Оголошення')
    await navigate()
  })
  await test('mobile filters open without horizontal overflow', async () => {
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
    assert(await evaluate('document.documentElement.scrollWidth <= innerWidth'))
    await evaluate('[...document.querySelectorAll("button")].find(b => b.textContent.includes("Фільтри товарів")).click()')
    assert(await evaluate('document.querySelector("dialog[open] input[type=radio]").checkVisibility()'))
  })
  await test('login, profile, create, moderation and unknown routes keep anonymous access rules', async () => {
    for (const [path, heading] of [['/login', 'З поверненням!'], ['/profile', 'Особистий профіль'],
      ['/create', 'З поверненням!'], ['/moderation', 'Доступ обмежено'], ['/missing-route', '404 - Сторінку не знайдено']]) {
      await navigate(path)
      await waitFor(`document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(heading)}`)
    }
  })
  await test('product route uses the details API and retains the actual listing title', async () => {
    await navigate('/product/listing-1')
    await waitFor('document.querySelector("[aria-labelledby=seller-heading] img")?.naturalWidth > 0')
    await evaluate('document.querySelector("[aria-labelledby=seller-heading] img").dispatchEvent(new Event("error"))')
    await waitFor('document.querySelector("[aria-labelledby=seller-heading] span > svg")')
    await waitFor('document.querySelector("h1")?.textContent.trim() === "Оголошення 1"')
  })
  await test('catalog improvements retain sorting and filters when returning from a listing', async () => {
    await navigate('/catalog?categoryId=electronics-uuid&page=2')
    await evaluate(`(() => {
      const sort = document.querySelector('select[aria-label="Сортування"]')
      sort.value = 'price-asc'
      sort.dispatchEvent(new Event('change', { bubbles: true }))
    })()`)
    await waitFor('location.search.includes("sortBy=price") && !location.search.includes("page=")')
    await loaded()
    const original = await evaluate('location.search')
    assert.equal((await params()).get('categoryId'), 'electronics-uuid')
    assert.equal((await params()).get('order'), 'asc')
    const listing = await evaluate('document.querySelector("article a").pathname')
    await evaluate('document.querySelector("article a").click()')
    await waitFor('document.querySelector("#similar-heading")')
    assert.equal(await evaluate(`!!document.querySelector('section[aria-labelledby=similar-heading] a[href="${listing}"]')`), false)
    await evaluate('document.querySelector("article > a").click()')
    await waitFor('location.pathname === "/catalog"')
    assert.equal(await evaluate('location.search'), original)
  })

  await test('catalog improvements gallery supports buttons, keyboard, swipes and sharing fallback', async () => {
    await navigate('/product/listing-2')
    await waitFor('document.querySelector("dialog")')
    await evaluate('document.querySelector("button[aria-label=\\"Розгорнути фото\\"]").click()')
    await waitFor('document.querySelector("dialog[open]")')
    await evaluate(`document.querySelector('dialog button[aria-label="Наступне фото"]').click()`)
    await waitFor('document.querySelector("dialog p").textContent === "2 / 2"')
    await evaluate('document.querySelector("dialog").dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowLeft",bubbles:true}))')
    await waitFor('document.querySelector("dialog p").textContent === "1 / 2"')
    await evaluate(`(() => {
      const el = document.querySelector('dialog > div')
      for (const [type, x] of [['touchstart', 160], ['touchend', 10]]) {
        const touch = new Touch({identifier: 1, target: el, clientX: x, clientY: 50})
        el.dispatchEvent(new TouchEvent(type, {bubbles:true, touches:[touch], changedTouches:[touch]}))
      }
    })()`)
    await waitFor('document.querySelector("dialog p").textContent === "2 / 2"')
    await evaluate(`document.querySelector('dialog button[aria-label="Закрити фото"]').click()
      Object.defineProperty(navigator, 'share', {value: undefined})
      Object.defineProperty(navigator, 'clipboard', {value: {writeText: url => window.copied = url}})`)
    await click('Поділитися')
    await waitFor('window.copied === location.href')
  })

  await test('public seller link, active listings, pagination and unavailable profile', async () => {
    await navigate('/product/listing-1')
    await waitFor('document.querySelector("a[href*=student-id]")')
    await evaluate('document.querySelector("a[href*=student-id]").click()')
    await waitFor('document.querySelectorAll("article").length === 12 && document.querySelector("h1").textContent === "Seller"')
    await navigate('/users/student-id?page=2')
    await waitFor('document.querySelectorAll("article").length === 1')
    await navigate('/users/unknown')
    await waitFor('document.querySelector("h1")?.textContent.includes("недоступний")')
  })
  await test('listing editor checks ownership, prefills the form and patches only changed fields', async () => {
    await navigate('/product/listing-2/edit')
    await waitFor('location.pathname === "/login"')
    assert.equal((await params()).get('next'), '/product/listing-2/edit')
    authenticated = true
    account = 'other'
    await navigate('/product/listing-2/edit')
    await waitFor('document.querySelector("main [role=alert]")')
    assert.equal(await evaluate('!!document.querySelector("#listing-title")'), false)
    account = 'student-id'
    await navigate('/profile')
    const edit = `document.querySelector('a[href="/product/listing-2/edit"]')`
    await waitFor(edit)
    await evaluate(edit + '.click()')
    await waitFor('document.querySelector("#listing-category")?.value === "electronics-uuid"')
    assert.equal(await evaluate('document.querySelector("#listing-title").value'), products[1].title)
    assert.equal(await evaluate('document.querySelector("#listing-location").value'), products[1].location)
    await input('#listing-title', 'Updated title')
    await evaluate(`(() => {
      const condition = document.querySelector('#listing-condition')
      condition.value = 'USED'
      condition.dispatchEvent(new Event('change', { bubbles: true }))
    })()`)
    await evaluate('document.querySelector("#listing-title").form.requestSubmit()')
    await waitFor('location.pathname === "/product/listing-2"')
    assert.deepEqual(listingPatch, { title: 'Updated title', condition: 'USED' })
    authenticated = false
  })
  await test('edit mixes saved and new photos, changes cover and retries without uploading twice', async () => {
    authenticated = true
    await navigate('/product/listing-2/edit')
    await waitFor('document.querySelector("#listing-category")?.value === "electronics-uuid"')
    const press = label => evaluate(`document.querySelector('button[aria-label="${label}"]').click()`)
    const submit = () => evaluate('document.querySelector("#listing-title").form.requestSubmit()')
    await evaluate(`(() => {
      const input = document.querySelector('input[type=file]')
      const transfer = new DataTransfer()
      const bytes = atob(document.createElement('canvas').toDataURL().split(',')[1])
      transfer.items.add(new File([Uint8Array.from(bytes, c => c.charCodeAt(0))], 'new.png', { type: 'image/png' }))
      input.files = transfer.files
      input.dispatchEvent(new Event('change', { bubbles: true }))
    })()`)
    await press('Зробити фото 3 обкладинкою')
    await press('Перемістити фото 2 пізніше')
    rejectEdit = true
    await submit()
    await waitFor('document.querySelector("main [role=alert]")?.textContent.includes("Test save failure")')
    assert.deepEqual(listingPatch, { images: [base + '/new.png', photoUrls[1], photoUrls[0]] })
    rejectEdit = false
    await press('Видалити фото 2')
    await press('Перемістити фото 2 раніше')
    await submit()
    await waitFor('location.pathname === "/product/listing-2"')
    assert.deepEqual(listingPatch, { images: [photoUrls[0], base + '/new.png'] })
    assert.equal(uploads, 1)
    authenticated = false
  })
  await test('profile settings save details, privacy and avatar across reloads', async () => {
    authenticated = true
    await navigate('/profile')
    await waitFor('document.querySelector("#profile-tab-settings")')
    await evaluate('document.querySelector("#profile-tab-settings").click()')
    await input('input[name=name]', 'Student Example')
    await evaluate('document.querySelector("input[name=showEmail]").click()')
    await click('Зберегти зміни')
    await waitFor('document.querySelector("h1").textContent.trim() === "Student Example"')
    assert.deepEqual(profileChanges, { name: 'Student Example', showEmail: false })
    await evaluate(`(() => {
      const file = document.querySelector("input[type=file]")
      const transfer = new DataTransfer()
      transfer.items.add(new File(["mock"], "photo.png", {type:"image/png"}))
      file.files = transfer.files
      file.dispatchEvent(new Event("change", { bubbles: true }))
    })()`)
    await waitFor('document.querySelector("#profile-panel-settings img")')
    await navigate('/profile')
    await waitFor('document.querySelector("#profile-tab-settings")')
    await evaluate('document.querySelector("#profile-tab-settings").click()')
    assert.equal(await evaluate('document.querySelector("input[name=showEmail]").checked'), false)
    await click('Видалити фото')
    await waitFor('!document.querySelector("#profile-panel-settings img")')
    assert.equal(profileChanges.avatarUrl, null)
    profileChanges = {}
  })
  await test('password mismatch and cancelled deletion do not submit; confirmed actions sign out', async () => {
    for (const deleting of [false, true]) {
      authenticated = true
      accountAction = undefined
      await navigate('/profile')
      await waitFor('document.querySelector("#profile-tab-settings")')
      await evaluate('document.querySelector("#profile-tab-settings").click()')
      await click('Видалити акаунт')
      await click('Скасувати')
      assert.equal(accountAction, undefined)
      if (deleting) {
        await click('Видалити акаунт')
        await input('#profile-panel-settings section > form input[name=currentPassword]', 'test-current')
        await click('Видалити назавжди')
        await waitFor('location.pathname === "/"')
        assert.deepEqual(accountAction, { action: 'DELETE /api/users/me', body: { currentPassword: 'test-current' } })
      } else {
        await input('input[name=currentPassword]', 'test-current')
        await input('input[name=newPassword]', 'test-updated')
        await input('input[name=repeat]', 'mismatch')
        await click('Змінити пароль')
        await waitFor('document.querySelector("#profile-panel-settings [role=alert]")')
        assert.equal(accountAction, undefined)
        await input('input[name=repeat]', 'test-updated')
        await click('Змінити пароль')
        await waitFor('location.pathname === "/login"')
        assert.deepEqual(accountAction, { action: 'PATCH /api/users/me/password',
          body: { currentPassword: 'test-current', newPassword: 'test-updated' } })
      }
    }
  })
  await test('buyer submits a report and a moderator hides and restores the listing', async () => {
    authenticated = true
    account = 'buyer'
    await navigate('/product/listing-1')
    await waitFor('document.querySelector("#seller-heading")')
    await click('Поскаржитися')
    await evaluate(`(() => {
      const reason = document.querySelector('select[aria-label="Причина скарги"]')
      reason.value = 'SPAM'
      reason.dispatchEvent(new Event('change', { bubbles: true }))
    })()`)
    await click('Надіслати скаргу')
    await waitFor('document.body.innerText.includes("Скаргу передано на розгляд")')
    account = 'moderator'
    browserRole = 'MODERATOR'
    await navigate('/moderation')
    await waitFor('document.querySelector("input[name=reason]")')
    await input('input[name=reason]', 'Spam')
    await click('Приховати оголошення')
    await waitFor('document.body.innerText.includes("Оголошення приховано")')
    await click('Приховані')
    await waitFor('document.body.innerText.includes("Відновити оголошення")')
    await click('Відновити оголошення')
    await waitFor('document.body.innerText.includes("Оголошення відновлено")')
    assert.equal(reportView, '')
    authenticated = false
    account = 'student-id'
    browserRole = 'USER'
  })

  await test('authenticated profile, create form and moderator panel remain available', async () => {
    authenticated = true
    await navigate('/profile')
    await waitFor('document.querySelector("h1")?.textContent.trim() === "Тестовий студент"')
    await navigate('/create')
    await waitFor('document.querySelector("h1")?.textContent.trim() === "Створити нове оголошення"')
    await waitFor('document.querySelectorAll("select option").length > 5')
    await navigate('/moderation')
    assert.equal(await evaluate('document.querySelector("h1").textContent.trim()'), 'Доступ обмежено')
    browserRole = 'MODERATOR'
    await navigate('/moderation')
    await waitFor('document.querySelector("h1")?.textContent.trim() === "Панель модерації" && document.querySelector("tbody tr")')
    authenticated = false
    assert.deepEqual(exceptions, [])
  })
} finally {
  socket?.close()
  for (const call of pending.values()) clearTimeout(call.timer)
  const exited = once(browser, 'exit')
  browser.kill()
  await Promise.race([exited, delay(3000)])
  await new Promise((done) => server.httpServer.close(done))
  const absoluteProfile = resolve(profile)
  assert.equal(dirname(absoluteProfile), resolve(tmpdir()))
  assert(basename(absoluteProfile).startsWith('fmn57-browser-'))
  await rm(absoluteProfile, { recursive: true, force: true, maxRetries: 3 }).catch(() => {})
}
