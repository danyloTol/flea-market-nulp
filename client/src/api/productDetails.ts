import type { ProductCondition } from './products'
import { apiFetch, invalidResponse, readJson } from './http.ts'
export interface ProductDetails {
  createdAt?: string
  status?: 'ACTIVE' | 'SOLD'
  condition?: ProductCondition
  id: string
  userId?: string
  categoryId?: string
  title: string
  description: string
  price: number
  location: string
  images: string[]
  category: { name: string }
  user: {
    name: string
    avatarUrl?: string | null
    email: string | null
    telegram: string | null
    institute: string | null
  }
}

function isProductDetails(value: unknown): value is ProductDetails {
  if (!value || typeof value !== 'object') return false
  const product = value as Partial<ProductDetails>
  return typeof product.id === 'string'
    && (product.condition == null || product.condition === 'NEW' || product.condition === 'USED')
    && typeof product.title === 'string'
    && typeof product.description === 'string'
    && typeof product.price === 'number' && Number.isFinite(product.price)
    && typeof product.location === 'string'
    && Array.isArray(product.images) && product.images.every((url) => typeof url === 'string')
    && product.category !== null && typeof product.category === 'object'
    && typeof product.category.name === 'string'
    && product.user !== null && typeof product.user === 'object'
    && typeof product.user.name === 'string'
    && (product.user.avatarUrl == null || typeof product.user.avatarUrl === 'string')
    && (product.user.email === null || typeof product.user.email === 'string')
    && (product.user.telegram === null || typeof product.user.telegram === 'string')
    && (product.user.institute === null || typeof product.user.institute === 'string')
}

export async function getProductDetails(
  id: string,
  signal?: AbortSignal,
): Promise<ProductDetails | null> {
  const response = await apiFetch(`/products/${encodeURIComponent(id)}`, { signal })
  if (response.status === 404) return null
  const product: unknown = await readJson(response, 'Не вдалося завантажити оголошення')
  if (!isProductDetails(product)) throw invalidResponse()
  return product
}
