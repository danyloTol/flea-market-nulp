import { NULP_LOCATION_OPTIONS, type FilterOption } from '../types/filters'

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

interface CategoriesResponse {
  data: ProductCategory[]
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

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')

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
  const result = (await response.json()) as CategoriesResponse
  return Array.isArray(result.data) ? result.data : []
}

export async function getCatalogOptions(signal?: AbortSignal): Promise<CatalogOptions> {
  const apiCategories = await getCategories(signal)

  return {
    categories: [
      { id: 'all', label: 'Усі категорії' },
      ...apiCategories.map((cat) => ({
        id: cat.id,
        label: cat.name,
      })),
    ],
    locations: [
      { id: 'all', label: 'Будь-який корпус або гуртожиток' },
      ...NULP_LOCATION_OPTIONS,
    ],
  }
}