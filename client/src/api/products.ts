import { authFetch } from './session.ts'
import type { FilterOption } from '../types/filters'

export interface ProductCategory {
  id: string
  name: string
  slug: string
}

export interface Product {
  id: string
  title: string
  price: number
  images: string[]
  location: string
  category: ProductCategory
  createdAt: string
}

export interface ProductsResponse {
  data: Product[]
  pagination: {
    total: number
    page: number
    limit: number
    totalPages: number
  }
}

interface ProductsQuery {
  search?: string
  categoryId?: string
  location?: string
  minPrice?: string
  maxPrice?: string
  page: number
  limit: number
}

export interface CatalogOptions {
  categories: FilterOption[]
  locations: FilterOption[]
}

export interface CreateProductPayload {
  title: string
  description: string
  price: number
  location: string
  categoryId: string
  images: string[]
}

export const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')

export function createProductsQuery(query: ProductsQuery): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value))
  }
  return params.toString()
}

export async function getProducts(
  query: string,
  signal?: AbortSignal,
): Promise<ProductsResponse> {
  const response = await fetch(`${apiBaseUrl}/products?${query}`, { signal })
  if (!response.ok) throw new Error('Не вдалося завантажити оголошення')
  return response.json()
}

// The API has no category/location dictionaries. Read every unfiltered page so
// options use real category UUIDs and location strings, including later pages.
export async function getCatalogOptions(signal?: AbortSignal): Promise<CatalogOptions> {
  const categories = new Map<string, FilterOption>()
  const locations = new Set<string>()
  let page = 1
  let totalPages = 1

  do {
    const result = await getProducts(createProductsQuery({ page, limit: 50 }), signal)
    for (const product of result.data) {
      categories.set(product.category.id, {
        id: product.category.id,
        label: product.category.name,
      })
      locations.add(product.location)
    }
    totalPages = result.pagination.totalPages
    page += 1
  } while (page <= totalPages)

  return {
    categories: [
      { id: 'all', label: 'Усі категорії' },
      ...Array.from(categories.values()).sort((a, b) => a.label.localeCompare(b.label, 'uk')),
    ],
    locations: [
      { id: 'all', label: 'Будь-який корпус або гуртожиток' },
      ...Array.from(locations).sort((a, b) => a.localeCompare(b, 'uk', { numeric: true }))
        .map((location) => ({ id: location, label: location })),
    ],
  }
}

export async function uploadProductImage(file: File, token: string): Promise<string> {
  const formData = new FormData()
  formData.append('image', file)

  const response = await authFetch(`${apiBaseUrl}/upload`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  }).catch(() => {
    throw new Error('Не вдалося завантажити фото. Перевірте з’єднання з сервером.')
  })

  const data: { url?: unknown; message?: unknown } | null = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(typeof data?.message === 'string' ? data.message : 'Не вдалося завантажити фотографію.')
  }
  if (typeof data?.url !== 'string' || !data.url.trim()) {
    throw new Error('Сервер не повернув посилання на завантажене фото.')
  }

  return data.url
}

export async function createProduct(payload: CreateProductPayload, token: string): Promise<string> {
  const response = await authFetch(`${apiBaseUrl}/products`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  }).catch(() => {
    throw new Error('Немає зв’язку з сервером. Оголошення не опубліковано.')
  })

  const data: { product?: { id?: unknown }; message?: unknown } | null = await response.json().catch(() => null)
  if (response.status !== 201) {
    throw new Error(!response.ok && typeof data?.message === 'string'
      ? data.message
      : 'Не вдалося підтвердити створення оголошення.')
  }

  const id = data?.product?.id
  if (typeof id !== 'string' || !id.trim()) {
    throw new Error('Сервер не повернув ID створеного оголошення.')
  }

  return id
}
