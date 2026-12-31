const { readFileSync } = require('node:fs')
const { stripTypeScriptTypes } = require('node:module')
const path = require('node:path')
const express = require('express')
const jwt = require('jsonwebtoken')

// Execute the real TypeScript handlers with an in-memory Prisma substitute.
// No Prisma client, database URL, or database connection is used by these tests.
function loadSource(relativePath, injections, exports) {
  const source = readFileSync(path.join(__dirname, '../..', relativePath), 'utf8')
  const code = stripTypeScriptTypes(source)
    .replace(/^import[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^export (?=const |class |(?:async )?function )/gm, '')
    .replace(/^export default \w+;?$/gm, '')
  return new Function(...Object.keys(injections), `${code}\nreturn { ${exports.join(', ')} };`)(...Object.values(injections))
}

const users = [
  { id: 'owner-a', name: 'Остап Політехнік', email: 'ostap@example.com', telegram: '@ostap_lpnu', institute: 'ІКНІ', createdAt: '2026-11-20T12:00:00Z' },
  { id: 'owner-b', name: 'Інший студент', email: 'other@example.com', telegram: null, institute: null, createdAt: '2026-11-20T12:00:00Z' },
]
function createProducts(count = 4) {
  return Array.from({ length: count }, (_, index) => ({
    id: `product-${index + 1}`, userId: 'owner-a', title: `Оголошення ${index + 1}`,
    description: `Опис ${index + 1}`, price: index * 100, status: index % 3 === 0 ? 'SOLD' : 'ACTIVE',
    images: [], location: '5-й корпус (ІКНІ)', createdAt: new Date(Date.UTC(2026, 10, 30) - index * 1000).toISOString(),
    categoryId: 'category', category: { id: 'category', name: 'Навчальні матеріали', slug: 'textbooks' },
  }))
}

async function createProfileApp(count = 4) {
  const state = {
    products: [...createProducts(count), { ...createProducts(1)[0], id: 'foreign-product', userId: 'owner-b', status: 'ACTIVE' }],
    calls: [], fail: null,
  }
  function checkFailure(operation) {
    if (state.fail === operation) throw new Error(`Controlled ${operation} failure`)
  }
  function matches(product, where) {
    return (!where.userId || product.userId === where.userId)
      && (where.hiddenReason !== null || !product.hiddenReason)
      && (!where.status || (typeof where.status === 'string' ? product.status === where.status : where.status.in.includes(product.status)))
  }
  const prisma = {
    $transaction: fn => fn(prisma),
    mediaAsset: { updateMany: ({ where }) => ({ count: where.url?.in?.length ?? 0 }) },
    session: { findFirst: async ({ where }) => {
      const user = users.find(u => u.id === where.userId && where.id === 'session-' + u.id)
      return user ? { user } : null
    } },
    user: { findUnique: async ({ where }) => {
      checkFailure('me')
      return users.find((user) => user.id === where.id) ?? null
    } },
    location: { findUnique: ({where}) => where },
    category: { findUnique: async ({ where }) => where.id === 'category' ? { id: where.id } : null },
    product: {
      findFirst: async ({ where, include }) => {
        const product = state.products.find(item => item.id === where.id)
        if (where.hiddenReason === null && product?.hiddenReason) return null
        const seller = { ...users[0], avatarUrl: 'https://example.org/photo.jpg', avatarPublicId: 'private', ...state.privacy }
        const user = Object.fromEntries(Object.keys(include.user.select).map(key => [key, seller[key]]))
        return product && { ...product, user }
      },
      findMany: async (query) => {
        checkFailure('list')
        state.calls.push({ operation: 'findMany', query })
        return state.products.filter((product) => matches(product, query.where)).slice(query.skip, query.skip + query.take)
      },
      count: async ({ where }) => state.products.filter((product) => matches(product, where)).length,
      findUnique: async ({ where }) => state.products.find((product) => product.id === where.id) ?? null,
      update: async ({ where, data }) => {
        checkFailure('update')
        state.calls.push({ operation: 'update', id: where.id })
        const index = state.products.findIndex((product) => product.id === where.id)
        state.products[index] = { ...state.products[index], ...data }
        return state.products[index]
      },
      delete: async ({ where }) => {
        checkFailure('delete')
        state.calls.push({ operation: 'delete', id: where.id })
        state.products = state.products.filter((product) => product.id !== where.id)
      },
    },
  }
  const media = loadSource('src/services/media.ts', {}, ['bindPhotos', 'InvalidUpload'])
  const handlers = loadSource('src/controllers/productController.ts', { ...media, prisma, ProductStatus: { ACTIVE: 'ACTIVE', SOLD: 'SOLD' } },
    ['getProducts', 'getMyProducts', 'getProductById', 'createProduct', 'editProduct', 'updateProductStatus', 'deleteProduct'])
  const { getMe } = loadSource('src/controllers/authController.ts', { prisma, jwt, bcrypt: {} }, ['getMe'])
  const jwtSecret = 'profile-test-only-secret'
  const { authenticateToken } = loadSource('src/middleware/authMiddleware.ts', { prisma, jwt, jwtSecret }, ['authenticateToken'])
  const { router } = loadSource('src/routes/productRoutes.ts', { Router: express.Router, ...handlers, authenticateToken }, ['router'])
  const app = express()
  app.use(express.json())
  app.get('/api/auth/me', authenticateToken, getMe)
  app.use('/api/products', router)
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener))
  })
  return {
    state, router, url: `http://127.0.0.1:${server.address().port}`,
    token: (userId = 'owner-a') => jwt.sign({ userId, sessionId: 'session-' + userId }, jwtSecret, { expiresIn: '1h' }),
    close: () => new Promise((resolve) => server.close(resolve)),
  }
}
module.exports = { createProfileApp }
