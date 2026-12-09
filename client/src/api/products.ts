import { LOCATIONS, type FilterOption } from '../types/filters'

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

export async function getCategories(signal?: AbortSignal): Promise<ProductCategory[]> {
  const response = await fetch(`${apiBaseUrl}/categories`, { signal })
  if (!response.ok) throw new Error('Не вдалося завантажити категорії')
  const payload: { data?: unknown } | null = await response.json()
  if (!Array.isArray(payload?.data) || !payload.data.every((item): item is ProductCategory =>
    typeof item?.id === 'string' && typeof item.name === 'string' && typeof item.slug === 'string'
  )) {
    throw new Error('Сервер повернув некоректний список категорій')
  }
  return payload.data
}

export async function getCatalogOptions(signal?: AbortSignal): Promise<CatalogOptions> {
  const [categories, firstPage] = await Promise.all([
    getCategories(signal),
    getProducts(createProductsQuery({ page: 1, limit: 50 }), signal),
  ])

  // Keep locations used by existing listings alongside the publication options.
  const locations = new Set(LOCATIONS.map(({ label }) => label))
  for (const product of firstPage.data) locations.add(product.location)
  for (let page = 2; page <= firstPage.pagination.totalPages; page++) {
    const { data } = await getProducts(createProductsQuery({ page, limit: 50 }), signal)
    for (const product of data) locations.add(product.location)
  }

  return {
    categories: [
      { id: 'all', label: 'Усі категорії' },
      ...categories.map(({ id, name }) => ({ id, label: name })),
    ],
    locations: [
      { id: 'all', label: 'Будь-який корпус або гуртожиток' },
      ...Array.from(locations).sort((a, b) => a.localeCompare(b, 'uk', { numeric: true }))
        .map((location) => ({ id: location, label: location })),
    ],
  }
}
