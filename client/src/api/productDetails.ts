export interface ProductDetails {
  id: string
  title: string
  description: string
  price: number
  location: string
  images: string[]
  category: { name: string }
  user: {
    name: string
    email: string
    telegram: string | null
    institute: string | null
  }
}

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')

function isProductDetails(value: unknown): value is ProductDetails {
  if (!value || typeof value !== 'object') return false
  const product = value as Partial<ProductDetails>
  return typeof product.id === 'string'
    && typeof product.title === 'string'
    && typeof product.description === 'string'
    && typeof product.price === 'number' && Number.isFinite(product.price)
    && typeof product.location === 'string'
    && Array.isArray(product.images) && product.images.every((url) => typeof url === 'string')
    && product.category !== null && typeof product.category === 'object'
    && typeof product.category.name === 'string'
    && product.user !== null && typeof product.user === 'object'
    && typeof product.user.name === 'string'
    && typeof product.user.email === 'string'
    && (product.user.telegram === null || typeof product.user.telegram === 'string')
    && (product.user.institute === null || typeof product.user.institute === 'string')
}

export async function getProductDetails(
  id: string,
  signal?: AbortSignal,
): Promise<ProductDetails | null> {
  const response = await fetch(`${apiBaseUrl}/products/${encodeURIComponent(id)}`, { signal })
  if (response.status === 404) return null
  if (!response.ok) throw new Error('Не вдалося завантажити оголошення')

  const product: unknown = await response.json()
  if (!isProductDetails(product)) throw new Error('Некоректна відповідь сервера')
  return product
}
